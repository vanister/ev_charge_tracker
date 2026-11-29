import { describe, expect, it } from 'vitest';
import { validateToolArgs } from '../../../worker/assistant/validateToolArgs';
import { getToolsForArea } from '../../../worker/tools/toolRegistry';

const [propose] = getToolsForArea('sessions');

describe('validateToolArgs', () => {
  it('accepts valid arguments', () => {
    expect(
      validateToolArgs(propose, '{"action":"create","energyKwh":30,"locationId":"a1b2c"}')
    ).toEqual({
      success: true,
      data: { action: 'create', energyKwh: 30, locationId: 'a1b2c' }
    });
  });

  it('drops invalid optional fields and unknown keys and keeps the rest', () => {
    const raw = '{"action":"create","energyKwh":30,"chargedAt":"yesterday","notes":null,"extra":1}';

    expect(validateToolArgs(propose, raw)).toEqual({
      success: true,
      data: { action: 'create', energyKwh: 30 }
    });
  });

  it('fails when the action is invalid or missing', () => {
    expect(validateToolArgs(propose, '{"action":"delete","energyKwh":3}').success).toBe(false);
    expect(validateToolArgs(propose, '{"energyKwh":3}').success).toBe(false);
  });

  it('fails on bad json and non objects', () => {
    expect(validateToolArgs(propose, '{not json').success).toBe(false);
    expect(validateToolArgs(propose, '[1,2]').success).toBe(false);
  });
});
