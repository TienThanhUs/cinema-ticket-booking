import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoomsService } from '../../src/modules/rooms/rooms.service.js';

describe('rooms service', () => {
  let roomsRepo;
  let service;

  beforeEach(() => {
    roomsRepo = {
      list: vi.fn(),
      findById: vi.fn(),
      cinemaIsActive: vi.fn().mockResolvedValue(true),
      create: vi.fn(),
      update: vi.fn(),
      archive: vi.fn(),
    };
    service = createRoomsService({ roomsRepo });
  });

  it('forwards list queries and returns or reports missing rooms', async () => {
    const rooms = [{ id: 'room-1' }];
    roomsRepo.list.mockResolvedValue(rooms);
    roomsRepo.findById.mockResolvedValueOnce(rooms[0]).mockResolvedValueOnce(null);

    await expect(service.list({ cinemaId: 'cinema-1' }, { activeOnly: true })).resolves.toBe(rooms);
    expect(roomsRepo.list).toHaveBeenCalledWith({ cinemaId: 'cinema-1' }, { activeOnly: true });
    await expect(service.getById('room-1')).resolves.toBe(rooms[0]);
    await expect(service.getById('missing')).rejects.toMatchObject({ status: 404 });
  });

  it('requires an active cinema when creating and maps repository errors', async () => {
    const input = { cinemaId: 'cinema-1' };
    const room = { id: 'room-1' };
    roomsRepo.cinemaIsActive.mockResolvedValueOnce(false);
    await expect(service.create(input)).rejects.toMatchObject({ status: 422 });

    roomsRepo.create.mockResolvedValueOnce(room);
    await expect(service.create(input)).resolves.toBe(room);

    roomsRepo.create.mockRejectedValueOnce({ code: '23505' });
    await expect(service.create(input)).rejects.toMatchObject({ status: 409 });

    roomsRepo.create.mockRejectedValueOnce({ code: '23503' });
    await expect(service.create(input)).rejects.toMatchObject({ status: 409 });

    const error = new Error('database unavailable');
    roomsRepo.create.mockRejectedValueOnce(error);
    await expect(service.create(input)).rejects.toBe(error);
  });

  it('checks active room updates and reports missing records', async () => {
    const input = { cinemaId: 'cinema-1', status: 'active' };
    const room = { id: 'room-1' };
    roomsRepo.cinemaIsActive.mockResolvedValueOnce(false);
    await expect(service.update('room-1', input)).rejects.toMatchObject({ status: 422 });

    roomsRepo.update.mockResolvedValueOnce(room).mockResolvedValueOnce(null);
    await expect(service.update('room-1', input)).resolves.toBe(room);
    await expect(service.update('missing', input)).rejects.toMatchObject({ status: 404 });

    const error = { code: '23503' };
    roomsRepo.update.mockRejectedValueOnce(error);
    await expect(service.update('room-1', { ...input, status: 'inactive' })).rejects.toMatchObject({
      status: 409,
    });
  });

  it('archives rooms and reports missing records', async () => {
    roomsRepo.archive.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    await expect(service.archive('room-1')).resolves.toBeUndefined();
    await expect(service.archive('missing')).rejects.toMatchObject({ status: 404 });
  });
});
