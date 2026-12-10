import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiClient, ApiClientError } from './api-client';
import { analyticsBoardService } from './analytics-board.service';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('analyticsBoardService.tilesBatch', () => {
  it('calls /admin/analytics/tiles/batch once and normalizes numeric string cells', async () => {
    const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValueOnce({
      tiles: {
        '11916540': {
          id: '11916540',
          columns: ['registered_members'],
          rows: [{ registered_members: '1234' }],
          note: null,
          computedAt: '2026-12-10T10:00:00.000Z',
        },
      },
      missing: ['888'],
      errors: {},
    });

    const res = await analyticsBoardService.tilesBatch(['11916540', '888', '11916540']);

    expect(getSpy).toHaveBeenCalledWith('/admin/analytics/tiles/batch', { ids: '11916540,888' }, undefined);
    expect(res.tiles['11916540']?.rows).toEqual([{ registered_members: 1234 }]);
    expect(res.missing).toEqual(['888']);
  });

  it('falls back to individual tile endpoints if /tiles/batch returns 404 during a rolling deploy', async () => {
    const notFound = new ApiClientError({ code: 'NOT_FOUND', message: 'Not found', details: null, request_id: null }, 404);
    vi.spyOn(apiClient, 'get').mockImplementation(async (url: string) => {
      if (url === '/admin/analytics/tiles/batch') throw notFound;
      if (url === '/admin/analytics/tiles/11916540') {
        return {
          id: '11916540',
          columns: ['n'],
          rows: [{ n: '7' }],
          note: null,
          computedAt: '2026-12-10T10:00:00.000Z',
        };
      }
      throw notFound;
    });

    const res = await analyticsBoardService.tilesBatch(['11916540', '999']);
    expect(res.tiles['11916540']?.rows).toEqual([{ n: 7 }]);
    expect(res.missing).toEqual(['999']);
    expect(res.errors).toEqual({});
  });

  it('skips fallback completely when cachedOnly is set and /tiles/batch returns 404', async () => {
    const notFound = new ApiClientError({ code: 'NOT_FOUND', message: 'Not found', details: null, request_id: null }, 404);
    const getSpy = vi.spyOn(apiClient, 'get').mockRejectedValueOnce(notFound);

    const res = await analyticsBoardService.tilesBatch(['11916540'], { cachedOnly: true });
    expect(getSpy).toHaveBeenCalledTimes(1);
    expect(res).toEqual({ tiles: {}, missing: [], errors: {} });
  });
});
