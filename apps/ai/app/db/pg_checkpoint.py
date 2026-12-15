from __future__ import annotations

import base64
import logging
from collections.abc import AsyncIterator, Sequence
from typing import Any

from langchain_core.runnables import RunnableConfig
from langgraph.checkpoint.base import (
    BaseCheckpointSaver,
    ChannelVersions,
    Checkpoint,
    CheckpointMetadata,
    CheckpointTuple,
)
from langgraph.checkpoint.memory import MemorySaver
from psycopg.types.json import Jsonb

from app.db.vector_store import VectorStore

logger = logging.getLogger("aashvo.ai.checkpoint")


class PostgresJsonCheckpointSaver(BaseCheckpointSaver[str]):
    """
    Durable PostgreSQL LangGraph checkpoint saver backed by Prisma-managed
    `ai_graph_checkpoints` and `ai_graph_writes`, with automatic `MemorySaver`
    parity/fallback when DATABASE_URL is absent or tables are uninitialized.
    """

    def __init__(self, *, store: VectorStore, enabled: bool = True) -> None:
        super().__init__()
        self._store = store
        self._enabled = enabled
        self._memory = MemorySaver()

    @property
    def mode(self) -> str:
        return "postgres" if (self._enabled and self._store.pool is not None) else "memory"

    async def aget_tuple(self, config: RunnableConfig) -> CheckpointTuple | None:
        pool = self._store.pool if self._enabled else None
        if pool is None:
            return await self._memory.aget_tuple(config)

        configurable = config.get("configurable", {})
        thread_id = str(configurable.get("thread_id", ""))
        checkpoint_ns = str(configurable.get("checkpoint_ns", ""))
        checkpoint_id = configurable.get("checkpoint_id")

        if not thread_id:
            return await self._memory.aget_tuple(config)

        try:
            async with pool.connection() as conn, conn.cursor() as cur:
                if checkpoint_id:
                    await cur.execute(
                        """
                        SELECT thread_id, checkpoint_ns, checkpoint_id, parent_checkpoint_id,
                               checkpoint_type, checkpoint_b64, metadata_type, metadata_b64
                        FROM ai_graph_checkpoints
                        WHERE thread_id = %s AND checkpoint_ns = %s AND checkpoint_id = %s
                        LIMIT 1
                        """,
                        (thread_id, checkpoint_ns, str(checkpoint_id)),
                    )
                else:
                    await cur.execute(
                        """
                        SELECT thread_id, checkpoint_ns, checkpoint_id, parent_checkpoint_id,
                               checkpoint_type, checkpoint_b64, metadata_type, metadata_b64
                        FROM ai_graph_checkpoints
                        WHERE thread_id = %s AND checkpoint_ns = %s
                        ORDER BY created_at DESC
                        LIMIT 1
                        """,
                        (thread_id, checkpoint_ns),
                    )
                row = await cur.fetchone()
                if row is None:
                    return await self._memory.aget_tuple(config)

                await cur.execute(
                    """
                    SELECT task_id, channel, value_type, value_b64
                    FROM ai_graph_writes
                    WHERE thread_id = %s AND checkpoint_ns = %s AND checkpoint_id = %s
                    ORDER BY write_idx ASC
                    """,
                    (row["thread_id"], row["checkpoint_ns"], row["checkpoint_id"]),
                )
                write_rows = await cur.fetchall()

            checkpoint_obj: Checkpoint = self.serde.loads_typed(
                (row["checkpoint_type"], base64.b64decode(row["checkpoint_b64"]))
            )
            metadata_obj: CheckpointMetadata = self.serde.loads_typed(
                (row["metadata_type"], base64.b64decode(row["metadata_b64"]))
            )
            pending_writes = [
                (
                    wr["task_id"],
                    wr["channel"],
                    self.serde.loads_typed((wr["value_type"], base64.b64decode(wr["value_b64"]))),
                )
                for wr in write_rows
            ]
            parent_cfg: RunnableConfig | None = (
                {
                    "configurable": {
                        "thread_id": row["thread_id"],
                        "checkpoint_ns": row["checkpoint_ns"],
                        "checkpoint_id": row["parent_checkpoint_id"],
                    }
                }
                if row["parent_checkpoint_id"]
                else None
            )
            return CheckpointTuple(
                config={
                    "configurable": {
                        "thread_id": row["thread_id"],
                        "checkpoint_ns": row["checkpoint_ns"],
                        "checkpoint_id": row["checkpoint_id"],
                    }
                },
                checkpoint=checkpoint_obj,
                metadata=metadata_obj,
                parent_config=parent_cfg,
                pending_writes=pending_writes,
            )
        except Exception as exc:
            logger.warning("langgraph_pg_aget_fallback", extra={"extra_fields": {"error": str(exc)[:140]}})
            return await self._memory.aget_tuple(config)

    async def aput(
        self,
        config: RunnableConfig,
        checkpoint: Checkpoint,
        metadata: CheckpointMetadata,
        new_versions: ChannelVersions,
    ) -> RunnableConfig:
        updated_cfg = await self._memory.aput(config, checkpoint, metadata, new_versions)
        pool = self._store.pool if self._enabled else None
        if pool is None:
            return updated_cfg

        configurable = updated_cfg.get("configurable", {})
        thread_id = str(configurable.get("thread_id", ""))
        checkpoint_ns = str(configurable.get("checkpoint_ns", ""))
        checkpoint_id = str(configurable.get("checkpoint_id", checkpoint["id"]))
        parent_id = config.get("configurable", {}).get("checkpoint_id")

        ckpt_type, ckpt_bytes = self.serde.dumps_typed(checkpoint)
        meta_type, meta_bytes = self.serde.dumps_typed(metadata)

        try:
            async with pool.connection() as conn, conn.cursor() as cur:
                await cur.execute(
                    """
                    INSERT INTO ai_graph_checkpoints (
                      thread_id, checkpoint_ns, checkpoint_id, parent_checkpoint_id,
                      checkpoint_type, checkpoint_b64, metadata_type, metadata_b64, metadata_json
                    )
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
                    ON CONFLICT (thread_id, checkpoint_ns, checkpoint_id)
                    DO UPDATE SET
                      checkpoint_type = EXCLUDED.checkpoint_type,
                      checkpoint_b64 = EXCLUDED.checkpoint_b64,
                      metadata_type = EXCLUDED.metadata_type,
                      metadata_b64 = EXCLUDED.metadata_b64
                    """,
                    (
                        thread_id[:160],
                        checkpoint_ns[:120],
                        checkpoint_id[:120],
                        str(parent_id)[:120] if parent_id else None,
                        ckpt_type[:64],
                        base64.b64encode(ckpt_bytes).decode("ascii"),
                        meta_type[:64],
                        base64.b64encode(meta_bytes).decode("ascii"),
                        Jsonb({"step": metadata.get("step"), "source": metadata.get("source")}),
                    ),
                )
                await conn.commit()
        except Exception as exc:
            logger.warning("langgraph_pg_aput_fallback", extra={"extra_fields": {"error": str(exc)[:140]}})
        return updated_cfg

    async def aput_writes(
        self,
        config: RunnableConfig,
        writes: Sequence[tuple[str, Any]],
        task_id: str,
        task_path: str = "",
    ) -> None:
        await self._memory.aput_writes(config, writes, task_id, task_path=task_path)
        pool = self._store.pool if self._enabled else None
        if pool is None or not writes:
            return

        configurable = config.get("configurable", {})
        thread_id = str(configurable.get("thread_id", ""))
        checkpoint_ns = str(configurable.get("checkpoint_ns", ""))
        checkpoint_id = str(configurable.get("checkpoint_id", ""))
        if not thread_id or not checkpoint_id:
            return

        try:
            async with pool.connection() as conn, conn.cursor() as cur:
                for idx, (channel, value) in enumerate(writes):
                    val_type, val_bytes = self.serde.dumps_typed(value)
                    await cur.execute(
                        """
                        INSERT INTO ai_graph_writes (
                          thread_id, checkpoint_ns, checkpoint_id, task_id, write_idx,
                          channel, value_type, value_b64
                        )
                        VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                        ON CONFLICT (thread_id, checkpoint_ns, checkpoint_id, task_id, write_idx)
                        DO NOTHING
                        """,
                        (
                            thread_id[:160],
                            checkpoint_ns[:120],
                            checkpoint_id[:120],
                            task_id[:120],
                            idx,
                            str(channel)[:120],
                            val_type[:64],
                            base64.b64encode(val_bytes).decode("ascii"),
                        ),
                    )
                await conn.commit()
        except Exception as exc:
            logger.warning("langgraph_pg_aput_writes_fallback", extra={"extra_fields": {"error": str(exc)[:140]}})

    async def alist(
        self,
        config: RunnableConfig | None,
        *,
        filter: dict[str, Any] | None = None,
        before: RunnableConfig | None = None,
        limit: int | None = None,
    ) -> AsyncIterator[CheckpointTuple]:
        async for item in self._memory.alist(config, filter=filter, before=before, limit=limit):
            yield item
