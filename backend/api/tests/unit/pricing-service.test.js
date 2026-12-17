import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPricingService } from '../../src/modules/pricing/pricing.service.js';

describe('pricing service', () => {
  let pricingRepo;
  let service;

  beforeEach(() => {
    pricingRepo = {
      list: vi.fn(),
      cinemaExists: vi.fn().mockResolvedValue(true),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    };
    service = createPricingService({ pricingRepo });
  });

  it('forwards list queries and options', async () => {
    const rules = [{ id: 'rule-1' }];
    pricingRepo.list.mockResolvedValue(rules);

    await expect(service.list({ cinemaId: 'cinema-1' }, { activeOnly: true })).resolves.toBe(rules);
    expect(pricingRepo.list).toHaveBeenCalledWith({ cinemaId: 'cinema-1' }, { activeOnly: true });
  });

  it('validates cinemas and maps create errors', async () => {
    const input = { cinemaId: 'cinema-1' };
    const rule = { id: 'rule-1' };
    pricingRepo.create.mockResolvedValueOnce(rule);
    await expect(service.create(input)).resolves.toBe(rule);
    expect(pricingRepo.cinemaExists).toHaveBeenCalledWith(input.cinemaId);

    pricingRepo.create.mockRejectedValueOnce({ code: '23505' });
    await expect(service.create(input)).rejects.toMatchObject({ status: 409 });

    pricingRepo.create.mockRejectedValueOnce({ code: '23503' });
    await expect(service.create(input)).rejects.toMatchObject({ status: 409 });

    pricingRepo.cinemaExists.mockResolvedValueOnce(false);
    await expect(service.create(input)).rejects.toMatchObject({ status: 422 });
  });

  it('returns updated rules and handles missing records and repository errors', async () => {
    const input = { cinemaId: 'cinema-1' };
    const rule = { id: 'rule-1' };
    pricingRepo.update.mockResolvedValueOnce(rule);
    await expect(service.update('rule-1', input)).resolves.toBe(rule);

    pricingRepo.update.mockResolvedValueOnce(null);
    await expect(service.update('missing', input)).rejects.toMatchObject({ status: 404 });

    const error = new Error('database unavailable');
    pricingRepo.update.mockRejectedValueOnce(error);
    await expect(service.update('rule-1', input)).rejects.toBe(error);
  });

  it('deletes rules and reports missing records', async () => {
    pricingRepo.delete.mockResolvedValueOnce(true);
    await expect(service.delete('rule-1')).resolves.toBeUndefined();

    pricingRepo.delete.mockResolvedValueOnce(false);
    await expect(service.delete('missing')).rejects.toMatchObject({ status: 404 });
  });
});
