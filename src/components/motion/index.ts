// Aashvo motion primitives. Import from 'components/motion'; do not hand-roll scroll effects.
// <Reveal delay={0.1}>block</Reveal>: fade + 24px rise once in view. Old name: ScrollReveal.
// <Stagger className="grid ..."><StaggerItem>card</StaggerItem></Stagger>: children 60ms apart.
// <TextReveal as="h1" text={['Line one', 'Line two']} trigger="mount" />: lines rise from a mask;
//   by="word" splits words and adds an sr-only copy, so query that heading by role and name.
// <Parallax speed={-0.2}>layer</Parallax>: drift on scroll; pass progress= to share a scene's value.
// const p = useSectionProgress(ref): MotionValue 0..1; feed it to useTransform, never to state.
// <PinnedScene heightVh={300} minWidth={1024}>{(p) => <Scene progress={p} />}</PinnedScene>: sticky
//   frame; static (p = 1, normal flow) under reduced motion or below minWidth. No overflow-hidden
//   ancestors, and at most one pinned scene in view. Lay the static version out as a stack.
// <CountUp value={listings.length} />: real whole numbers only. <Marquee label="Localities">items
//   </Marquee>: slow loop. <Magnetic><button/></Magnetic>: mouse only. <ScrollProgress />: 2px bar.
export { APPLE_EASE, ScrollReveal } from './MotionPrimitives';
export { Reveal, type RevealProps } from './Reveal';
export { Stagger, StaggerItem, type StaggerProps, type StaggerItemProps } from './Stagger';
export { TextReveal, type TextRevealProps } from './TextReveal';
export { Parallax, type ParallaxProps } from './Parallax';
export { useSectionProgress, type SectionProgressOffset } from './useSectionProgress';
export { PinnedScene, type PinnedSceneProps } from './PinnedScene';
export { CountUp, type CountUpProps } from './CountUp';
export { Marquee, type MarqueeProps } from './Marquee';
export { Magnetic, type MagneticProps } from './Magnetic';
export { ScrollProgress, type ScrollProgressProps } from './ScrollProgress';
