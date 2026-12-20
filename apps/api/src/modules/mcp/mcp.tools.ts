import { z } from 'zod';

export type McpToolName =
  | 'search_properties'
  | 'search_family_stays'
  | 'get_property_details'
  | 'discover_flatmates'
  | 'get_compatibility_explanation'
  | 'compare_properties'
  | 'get_saved_properties'
  | 'prepare_inquiry'
  | 'submit_inquiry'
  | 'get_marketplace_guidance';

export interface McpToolDescriptor {
  name: McpToolName;
  title: string;
  description: string;
  requiresAuth: boolean;
  annotations: {
    title: string;
    readOnlyHint: boolean;
    destructiveHint: boolean;
    idempotentHint: boolean;
    openWorldHint: boolean;
  };
  inputSchema: Record<string, unknown>;
  schema: z.ZodTypeAny;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuidField = () => z.string().trim().regex(UUID_REGEX, 'Must be a valid UUID');

export const searchPropertiesSchema = z
  .object({
    city: z.string().trim().min(1).max(80).optional(),
    locality: z.string().trim().min(1).max(120).optional(),
    category: z.enum(['flats_rooms', 'family_stays']).optional(),
    roomType: z.enum(['private_room', 'shared_room', 'entire_flat']).optional(),
    furnishing: z.enum(['fully_furnished', 'semi_furnished', 'unfurnished']).optional(),
    genderPreference: z.enum(['any', 'female_only', 'male_only']).optional(),
    minRent: z.number().min(0).max(500000).optional(),
    maxRent: z.number().min(1000).max(500000).optional(),
    amenities: z.array(z.string().trim().min(1).max(40)).max(8).optional(),
    limit: z.number().int().min(1).max(20).optional(),
  })
  .strict();

export const searchFamilyStaysSchema = z
  .object({
    city: z.string().trim().min(1).max(80).optional(),
    locality: z.string().trim().min(1).max(120).optional(),
    mealsOffered: z.enum(['included', 'optional_extra', 'none']).optional(),
    minRent: z.number().min(0).max(500000).optional(),
    maxRent: z.number().min(1000).max(500000).optional(),
    limit: z.number().int().min(1).max(20).optional(),
  })
  .strict();

export const getPropertyDetailsSchema = z
  .object({
    propertyId: uuidField(),
  })
  .strict();

export const discoverFlatmatesSchema = z
  .object({
    city: z.string().trim().min(1).max(80).optional(),
    locality: z.string().trim().min(1).max(120).optional(),
    gender: z.enum(['any', 'Male', 'Female', 'Other']).optional(),
    minBudget: z.number().min(0).max(500000).optional(),
    maxBudget: z.number().min(1000).max(500000).optional(),
    hasRoom: z.boolean().optional(),
    roomType: z.enum(['private_room', 'shared_room', 'entire_flat']).optional(),
    foodHabit: z.enum(['Vegetarian', 'Non-Vegetarian', 'Vegan', 'Eggetarian']).optional(),
    sleepRoutine: z.enum(['Early Bird', 'Night Owl', 'Flexible']).optional(),
    limit: z.number().int().min(1).max(15).optional(),
  })
  .strict();

export const getCompatibilityExplanationSchema = z
  .object({
    targetUserId: uuidField(),
  })
  .strict();

export const comparePropertiesSchema = z
  .object({
    propertyIds: z.array(uuidField()).min(2).max(4),
  })
  .strict();

export const getSavedPropertiesSchema = z
  .object({
    itemType: z.enum(['property', 'family_stay', 'flatmate_profile', 'connect_profile']).optional(),
  })
  .strict();

export const prepareInquirySchema = z
  .object({
    propertyId: uuidField().optional(),
    targetFlatmateId: uuidField().optional(),
    moveInDate: z.string().trim().min(2).max(60).optional(),
    message: z.string().trim().min(5).max(1000).optional(),
  })
  .strict()
  .refine(
    (data) => Boolean(data.propertyId) !== Boolean(data.targetFlatmateId),
    'Specify exactly one target: either propertyId or targetFlatmateId.',
  );

export const submitInquirySchema = z
  .object({
    propertyId: uuidField().optional(),
    targetFlatmateId: uuidField().optional(),
    moveInDate: z.string().trim().min(2).max(60).optional(),
    message: z.string().trim().min(10).max(1000),
    senderPhone: z
      .string()
      .trim()
      .transform((v) => v.replace(/[\s\-()]/g, ''))
      .refine((v) => /^\+?[1-9]\d{9,14}$/.test(v), 'Valid international phone number required')
      .optional(),
    confirmed: z.literal(true),
    idempotencyKey: z.string().trim().min(6).max(80).optional(),
  })
  .strict()
  .refine(
    (data) => Boolean(data.propertyId) !== Boolean(data.targetFlatmateId),
    'Specify exactly one target: either propertyId or targetFlatmateId.',
  );

export const getMarketplaceGuidanceSchema = z
  .object({
    topic: z.string().trim().min(2).max(240),
    city: z.string().trim().min(1).max(80).optional(),
  })
  .strict();

export const MCP_TOOL_CATALOG: McpToolDescriptor[] = [
  {
    name: 'search_properties',
    title: 'Search Verified Properties',
    description:
      'Search active AASHVO property listings filtered by city, locality, rent, category, room type, furnishing, gender preference, and amenities. Returns privacy-safe public listing data.',
    requiresAuth: false,
    annotations: {
      title: 'Search Verified Properties',
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    schema: searchPropertiesSchema,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        city: { type: 'string', maxLength: 80 },
        locality: { type: 'string', maxLength: 120 },
        category: { type: 'string', enum: ['flats_rooms', 'family_stays'] },
        roomType: { type: 'string', enum: ['private_room', 'shared_room', 'entire_flat'] },
        furnishing: { type: 'string', enum: ['fully_furnished', 'semi_furnished', 'unfurnished'] },
        genderPreference: { type: 'string', enum: ['any', 'female_only', 'male_only'] },
        minRent: { type: 'number', minimum: 0 },
        maxRent: { type: 'number', minimum: 1000 },
        amenities: { type: 'array', items: { type: 'string' }, maxItems: 8 },
        limit: { type: 'integer', minimum: 1, maximum: 20 },
      },
    },
  },
  {
    name: 'search_family_stays',
    title: 'Search Genuine Family Stays',
    description:
      'Search verified AASHVO Family Stays where the host family lives on the property (familyLivesOnProperty=true), accurately reporting whether meals are included, optional_extra (with meal fee), or none.',
    requiresAuth: false,
    annotations: {
      title: 'Search Family Stays',
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    schema: searchFamilyStaysSchema,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        city: { type: 'string', maxLength: 80 },
        locality: { type: 'string', maxLength: 120 },
        mealsOffered: { type: 'string', enum: ['included', 'optional_extra', 'none'] },
        minRent: { type: 'number', minimum: 0 },
        maxRent: { type: 'number', minimum: 1000 },
        limit: { type: 'integer', minimum: 1, maximum: 20 },
      },
    },
  },
  {
    name: 'get_property_details',
    title: 'Get Verified Property Details',
    description:
      'Retrieve full public details for an active AASHVO listing while preserving masked-address privacy rules.',
    requiresAuth: false,
    annotations: {
      title: 'Get Property Details',
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    schema: getPropertyDetailsSchema,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['propertyId'],
      properties: {
        propertyId: { type: 'string', format: 'uuid' },
      },
    },
  },
  {
    name: 'discover_flatmates',
    title: 'Discover Flatmate Candidates',
    description:
      'Discover published, visible AASHVO Connect flatmate candidates using existing block & privacy restrictions.',
    requiresAuth: false,
    annotations: {
      title: 'Discover Flatmates',
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    schema: discoverFlatmatesSchema,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        city: { type: 'string', maxLength: 80 },
        locality: { type: 'string', maxLength: 120 },
        gender: { type: 'string', enum: ['any', 'Male', 'Female', 'Other'] },
        minBudget: { type: 'number', minimum: 0 },
        maxBudget: { type: 'number', minimum: 1000 },
        hasRoom: { type: 'boolean' },
        roomType: { type: 'string', enum: ['private_room', 'shared_room', 'entire_flat'] },
        foodHabit: {
          type: 'string',
          enum: ['Vegetarian', 'Non-Vegetarian', 'Vegan', 'Eggetarian'],
        },
        sleepRoutine: { type: 'string', enum: ['Early Bird', 'Night Owl', 'Flexible'] },
        limit: { type: 'integer', minimum: 1, maximum: 15 },
      },
    },
  },
  {
    name: 'get_compatibility_explanation',
    title: 'Explain Deterministic Flatmate Compatibility',
    description:
      'Explains the caller-specific 7-dimension deterministic compatibility score and lifestyle trade-offs for a visible flatmate candidate. Requires signed-in user.',
    requiresAuth: true,
    annotations: {
      title: 'Explain Flatmate Compatibility',
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    schema: getCompatibilityExplanationSchema,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['targetUserId'],
      properties: {
        targetUserId: { type: 'string', format: 'uuid' },
      },
    },
  },
  {
    name: 'compare_properties',
    title: 'Compare Active Properties',
    description:
      'Compare 2 to 4 real AASHVO listings side by side (monthly rent, deposit, maintenance, brokerage fee, meals, furnishing, amenities) using verified backend records only.',
    requiresAuth: false,
    annotations: {
      title: 'Compare Properties',
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    schema: comparePropertiesSchema,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['propertyIds'],
      properties: {
        propertyIds: {
          type: 'array',
          minItems: 2,
          maxItems: 4,
          items: { type: 'string', format: 'uuid' },
        },
      },
    },
  },
  {
    name: 'get_saved_properties',
    title: 'Get Caller Saved Listings',
    description:
      'Retrieve the authenticated caller’s own shortlisted properties, family stays, or Connect profiles.',
    requiresAuth: true,
    annotations: {
      title: 'Get Saved Properties',
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    schema: getSavedPropertiesSchema,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        itemType: {
          type: 'string',
          enum: ['property', 'family_stay', 'flatmate_profile', 'connect_profile'],
        },
      },
    },
  },
  {
    name: 'prepare_inquiry',
    title: 'Preview Property or Flatmate Inquiry',
    description:
      'Prepare and validate a non-mutating inquiry preview for a property or flatmate before requesting explicit user confirmation to submit.',
    requiresAuth: true,
    annotations: {
      title: 'Prepare Inquiry Preview',
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    schema: prepareInquirySchema,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        propertyId: { type: 'string', format: 'uuid' },
        targetFlatmateId: { type: 'string', format: 'uuid' },
        moveInDate: { type: 'string', maxLength: 60 },
        message: { type: 'string', minLength: 5, maxLength: 1000 },
      },
    },
  },
  {
    name: 'submit_inquiry',
    title: 'Submit Confirmed Inquiry',
    description:
      'Submit an authenticated property or flatmate inquiry after explicit user confirmation (`confirmed: true`). Enforces self-inquiry, block, duplicate-pending, and idempotency protections.',
    requiresAuth: true,
    annotations: {
      title: 'Submit Inquiry (Requires Confirmation)',
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
    schema: submitInquirySchema,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['message', 'confirmed'],
      properties: {
        propertyId: { type: 'string', format: 'uuid' },
        targetFlatmateId: { type: 'string', format: 'uuid' },
        moveInDate: { type: 'string', maxLength: 60 },
        message: { type: 'string', minLength: 10, maxLength: 1000 },
        senderPhone: { type: 'string', maxLength: 20 },
        confirmed: { type: 'boolean', enum: [true] },
        idempotencyKey: { type: 'string', minLength: 6, maxLength: 80 },
      },
    },
  },
  {
    name: 'get_marketplace_guidance',
    title: 'Get Grounded AASHVO Marketplace Guidance',
    description:
      'Answer accommodation safety, zero-brokerage, address privacy, Family Stays, or Rental Trust policy questions strictly grounded in verified AASHVO documents and citations.',
    requiresAuth: false,
    annotations: {
      title: 'Get Marketplace Guidance',
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    schema: getMarketplaceGuidanceSchema,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['topic'],
      properties: {
        topic: { type: 'string', minLength: 2, maxLength: 240 },
        city: { type: 'string', maxLength: 80 },
      },
    },
  },
];

export const ALLOWED_MCP_TOOLS = new Map<McpToolName, McpToolDescriptor>(
  MCP_TOOL_CATALOG.map((tool) => [tool.name, tool]),
);
