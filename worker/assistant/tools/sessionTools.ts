import { z } from 'zod';
import {
  MAX_ASSISTANT_TEXT_CHARS,
  proposeSessionSchema,
  type ToolDefinition
} from '../../../shared/assistant-tools';

export const RESPOND_TOOL_NAME = 'respond';

const sessionFields = proposeSessionSchema.shape.session.unwrap().shape;

// One flat object instead of sessionResponseSchema's union, which Gemma mishandles as tool
// parameters. Session fields can be null as well as left out, since Gemma handles null better.
// This only describes the args to the model; the Worker checks them with sessionResponseSchema
const respondArgsSchema = z.object({
  type: z.enum(['answer', 'question', 'proposal']),
  text: z.string().max(MAX_ASSISTANT_TEXT_CHARS).nullable(),
  proposeSession: z
    .object({
      type: proposeSessionSchema.shape.type,
      session: z
        .object({
          id: sessionFields.id.nullable(),
          vehicleId: sessionFields.vehicleId.nullable(),
          locationId: sessionFields.locationId.nullable(),
          // A plain number, since positive() becomes exclusiveMinimum: true, which Workers AI rejects
          energyKwh: z.number().nullish(),
          ratePerKwh: sessionFields.ratePerKwh.nullable(),
          chargedAt: sessionFields.chargedAt.nullable(),
          odometer: sessionFields.odometer.nullable(),
          gasPricePerGallon: sessionFields.gasPricePerGallon.nullable(),
          notes: sessionFields.notes.nullable()
        })
        .nullish()
    })
    .nullish()
});

export const SESSION_TOOLS: ToolDefinition[] = [
  {
    name: RESPOND_TOOL_NAME,
    description: 'Send your reply to the user: an answer, a question or a session proposal.',
    argsSchema: respondArgsSchema
  }
];
