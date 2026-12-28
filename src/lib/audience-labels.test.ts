import { describe, expect, it } from 'vitest';
import { gameLabel } from './audience-labels';

describe('gameLabel', () => {
  it('names zone_match variants Kick Off', () => {
    expect(gameLabel('zone_match')).toBe('Kick Off');
    expect(gameLabel('room:zone_match')).toBe('Kick Off');
    expect(gameLabel('room_zone_match')).toBe('Kick Off');
  });

  it('names newer games and keeps surface suffixes for other rooms', () => {
    expect(gameLabel('football_treble')).toBe('Football Treble');
    expect(gameLabel('room:football_treble')).toBe('Football Treble (friends room)');
    expect(gameLabel('room:career_path')).toBe('Career Path (friends room)');
    expect(gameLabel('sky_shot')).toBe('Sky Shot');
  });
});
