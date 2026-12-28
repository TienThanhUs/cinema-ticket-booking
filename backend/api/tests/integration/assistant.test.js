import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { createGeminiClient } from '../../src/modules/assistant/assistant.service.js';

const SAMPLE_SHOWTIMES = [
  {
    id: '11111111-1111-4111-8111-111111111101',
    movieTitle: 'Đào, Phở và Piano (IMAX)',
    cinemaName: 'CGV Vincom Đồng Khởi',
    screenName: 'Phòng IMAX 01',
    format: 'imax',
    startsAt: '2026-12-24T13:00:00.000Z',
    synopsis: 'Phim lịch sử về Hà Nội.',
    ageRating: 'T13',
    city: 'Thành phố Hồ Chí Minh',
    address: '72 Lê Thánh Tôn, Quận 1',
    minPrice: 125000,
  },
  {
    id: '11111111-1111-4111-8111-111111111102',
    movieTitle: 'Mai (2D Phụ đề)',
    cinemaName: 'CGV Sư Vạn Hạnh',
    screenName: 'Phòng 03',
    format: '2d',
    startsAt: '2026-12-24T15:00:00.000Z',
    synopsis: 'Phim tình cảm gia đình.',
    ageRating: 'T18',
    city: 'Thành phố Hồ Chí Minh',
    address: '11 Sư Vạn Hạnh, Quận 10',
    minPrice: 75000,
  },
];

describe('Assistant API (/api/v1/assistant/chat)', () => {
  it('returns grounded gemini suggestions and strips hallucinated showtimeIds', async () => {
    const assistantRepo = {
      listUpcomingShowtimes: vi.fn().mockResolvedValue(SAMPLE_SHOWTIMES),
    };
    const geminiClient = {
      generateSuggestions: vi.fn().mockResolvedValue({
        reply: 'Bạn có thể xem Đào, Phở và Piano bản IMAX tại CGV Vincom Đồng Khởi.',
        showtimeIds: [
          '11111111-1111-4111-8111-111111111101',
          '99999999-9999-4999-8999-999999999999',
        ],
      }),
    };
    const app = createApp({ assistantRepo, geminiClient });

    const res = await request(app)
      .post('/api/v1/assistant/chat')
      .send({ message: 'Tối nay có phim IMAX nào ở Quận 1?' })
      .expect(200);

    expect(res.body.data.mode).toBe('gemini');
    expect(res.body.data.reply).toContain('Đào, Phở và Piano');
    expect(res.body.data.suggestions).toHaveLength(1);
    expect(res.body.data.suggestions[0].id).toBe('11111111-1111-4111-8111-111111111101');
  });

  it('uses keyword fallback when geminiClient is null or throws', async () => {
    const assistantRepo = {
      listUpcomingShowtimes: vi.fn().mockResolvedValue(SAMPLE_SHOWTIMES),
    };
    const failingGemini = {
      generateSuggestions: vi.fn().mockRejectedValue(new Error('Gemini timeout')),
    };
    const app = createApp({ assistantRepo, geminiClient: failingGemini });

    const res = await request(app)
      .post('/api/v1/assistant/chat')
      .send({ message: 'Tìm phim tình cảm' })
      .expect(200);

    expect(res.body.data.mode).toBe('fallback');
    expect(res.body.data.suggestions.length).toBeGreaterThan(0);
    expect(res.body.data.suggestions[0].movieTitle).toContain('Mai');
  });

  it('returns 422 on invalid input and 429 on rate limit', async () => {
    const assistantRepo = {
      listUpcomingShowtimes: vi.fn().mockResolvedValue(SAMPLE_SHOWTIMES),
    };
    const validateApp = createApp({ assistantRepo, geminiClient: null, assistantRateLimitMax: 10 });

    await request(validateApp).post('/api/v1/assistant/chat').send({ message: '   ' }).expect(422);
    await request(validateApp)
      .post('/api/v1/assistant/chat')
      .send({ message: 'a'.repeat(501) })
      .expect(422);

    const limitedApp = createApp({ assistantRepo, geminiClient: null, assistantRateLimitMax: 2 });
    await request(limitedApp).post('/api/v1/assistant/chat').send({ message: 'Phim hay' }).expect(200);
    await request(limitedApp).post('/api/v1/assistant/chat').send({ message: 'Suất tối' }).expect(200);
    await request(limitedApp).post('/api/v1/assistant/chat').send({ message: 'Spam' }).expect(429);
  });

  it('createGeminiClient calls Gemini REST API with x-goog-api-key and parses JSON', async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: '```json\n{"reply":"Gợi ý phim Mai","showtimeIds":["11111111-1111-4111-8111-111111111102"]}\n```',
                },
              ],
            },
          },
        ],
      }),
    });

    const client = createGeminiClient({
      apiKey: 'test-gemini-key',
      model: 'gemini-3.5-flash-lite',
      fetchImpl,
    });
    const out = await client.generateSuggestions({
      message: 'Phim tình cảm',
      showtimes: SAMPLE_SHOWTIMES,
    });

    expect(out.reply).toBe('Gợi ý phim Mai');
    expect(out.showtimeIds).toEqual(['11111111-1111-4111-8111-111111111102']);
    expect(fetchImpl).toHaveBeenCalledWith(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ 'x-goog-api-key': 'test-gemini-key' }),
      })
    );
  });
});
