import { describe, expect, it } from 'vitest';
import { getToolsForArea } from '../../../worker/tools/toolRegistry';
import { validateToolArgs } from '../../../worker/assistant/validateToolArgs';

const [propose, find] = getToolsForArea('sessions');

describe('validateToolArgs', () => {
  it('accepts valid arguments', () => {
    const result = validateToolArgs(propose, '{"action":"create","energyKwh":30,"location":"l1"}');

    expect(result).toEqual({
      success: true,
      data: { action: 'create', energyKwh: 30, location: 'l1' }
    });
  });

  it('drops invalid optional fields and keeps the rest', () => {
    const result = validateToolArgs(
      propose,
      '{"action":"create","energyKwh":30,"chargedAt":"yesterday","notes":null}'
    );

    expect(result).toEqual({ success: true, data: { action: 'create', energyKwh: 30 } });
  });

  it('drops unknown keys', () => {
    expect(validateToolArgs(propose, '{"action":"update","session":"s1","extra":1}')).toEqual({
      success: true,
      data: { action: 'update', session: 's1' }
    });
  });

  it('fails when the action is invalid or missing', () => {
    expect(validateToolArgs(propose, '{"action":"delete","energyKwh":3}').success).toBe(false);
    expect(validateToolArgs(propose, '{"energyKwh":3}').success).toBe(false);
  });

  it('fails when nothing usable remains', () => {
    expect(validateToolArgs(find, '{"from":"soon"}').success).toBe(false);
  });

  it('fails on bad json and non objects', () => {
    expect(validateToolArgs(propose, '{not json').success).toBe(false);
    expect(validateToolArgs(propose, '[1,2]').success).toBe(false);
  });

  it('accepts an empty argument string for a tool with no required fields', () => {
    expect(validateToolArgs(find, '')).toEqual({ success: true, data: {} });
  });
});
