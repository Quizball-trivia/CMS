import { describe, expect, it } from 'vitest';
import { isNotResendable, isStaleVersion } from '../errors';
import { createFreecrocoMock } from '../mock';

const TODAY = '2026-10-05';
const make = () => createFreecrocoMock({ today: TODAY, delayMs: 0 });

describe('freecroco mock backend', () => {
  it('refuses to resend anything that is not dead, with not_resendable', async () => {
    const mock = make();
    const { items } = await mock.listDeliveries({ status: 'sent' });
    const error = await mock.resendDelivery(items[0].eventId).catch((e: unknown) => e);
    expect(isNotResendable(error)).toBe(true);
    expect(isStaleVersion(error)).toBe(false);
  });
});
