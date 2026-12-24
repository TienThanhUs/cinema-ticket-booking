import { formatCurrency, formatDateTime } from '@cinema/shared';

function toSuggestionDto(showtime) {
  return {
    id: showtime.id,
    movieTitle: showtime.movieTitle,
    cinemaName: showtime.cinemaName,
    screenName: showtime.screenName,
    format: showtime.format,
    startsAt: showtime.startsAt,
    minPrice: showtime.minPrice,
  };
}

function buildFallbackReply(message, showtimes) {
  const normalized = message.toLowerCase();
  const tokens = normalized
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);

  const scored = showtimes
    .map((s) => {
      const haystack = [
        s.movieTitle,
        s.cinemaName,
        s.screenName,
        s.format,
        s.synopsis,
        s.city,
        s.address,
      ]
        .join(' ')
        .toLowerCase();
      const score = tokens.reduce((acc, token) => (haystack.includes(token) ? acc + 1 : acc), 0);
      return { showtime: s, score };
    })
    .sort((a, b) => b.score - a.score);

  const matched = scored.filter((item) => item.score > 0).slice(0, 3);
  const picks = (matched.length > 0 ? matched : scored.slice(0, 3)).map((item) => item.showtime);

  return {
    reply:
      matched.length > 0
        ? `Dưới đây là ${picks.length} suất chiếu đang mở bán phù hợp với yêu cầu của bạn:`
        : `Hiện có ${picks.length} suất chiếu sắp tới đang mở bán, bạn có thể chọn nhanh bên dưới:`,
    suggestions: picks.map(toSuggestionDto),
    mode: 'fallback',
  };
}

function buildGeminiPrompt(message, showtimes) {
  const catalogContext = showtimes.map((s) => ({
    id: s.id,
    movieTitle: s.movieTitle,
    cinemaName: s.cinemaName,
    screenName: s.screenName,
    format: s.format.toUpperCase(),
    startsAtLocal: formatDateTime(s.startsAt),
    minPrice: s.minPrice !== null ? formatCurrency(s.minPrice) : 'Chưa cập nhật',
    ageRating: s.ageRating,
    synopsis: s.synopsis,
    address: s.address,
  }));

  return [
    'Bạn là Trợ lý Cinema VN hỗ trợ khách đặt vé xem phim bằng tiếng Việt có dấu, thân thiện và ngắn gọn (tối đa 3 câu).',
    'QUY TẮC BẮT BUỘC:',
    '1. CHỈ được gợi ý phim và suất chiếu có trong danh sách JSON bên dưới. Tuyệt đối không tự bịa thêm phim, rạp hoặc giờ chiếu.',
    '2. Trả về đúng JSON hợp lệ theo mẫu: {"reply": "...", "showtimeIds": ["uuid-1", "uuid-2"]}.',
    '3. Chọn tối đa 3 showtimeIds phù hợp nhất; nếu không có suất nào khớp thì trả showtimeIds: [] và giải thích ngắn gọn.',
    `DANH SÁCH SUẤT CHIẾU ĐANG MỞ BÁN:\n${JSON.stringify(catalogContext)}`,
    `CÂU HỎI CỦA KHÁCH:\n${message}`,
  ].join('\n\n');
}

export function createGeminiClient({
  apiKey,
  model = 'gemini-3.5-flash-lite',
  fetchImpl = fetch,
  timeoutMs = 10_000,
} = {}) {
  if (!apiKey) return null;

  return {
    async generateSuggestions({ message, showtimes }) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
      const response = await fetchImpl(url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: buildGeminiPrompt(message, showtimes) }] }],
          generationConfig: {
            temperature: 0.2,
            responseMimeType: 'application/json',
          },
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (!response.ok) {
        const bodyText = await response.text().catch(() => '');
        throw new Error(`Gemini API ${response.status}: ${bodyText.slice(0, 200)}`);
      }

      const data = await response.json();
      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (typeof rawText !== 'string' || !rawText.trim()) {
        throw new Error('Gemini API returned empty text');
      }

      const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
      return JSON.parse(cleaned);
    },
  };
}

export function createAssistantService({ assistantRepo, geminiClient = null, logger = null } = {}) {
  return {
    async chat({ message }) {
      const showtimes = await assistantRepo.listUpcomingShowtimes({ limit: 30 });
      if (showtimes.length === 0) {
        return {
          reply: 'Hiện chưa có suất chiếu nào đang mở bán sắp tới. Vui lòng quay lại sau nhé!',
          suggestions: [],
          mode: 'fallback',
        };
      }

      if (!geminiClient) {
        return buildFallbackReply(message, showtimes);
      }

      try {
        const result = await geminiClient.generateSuggestions({ message, showtimes });
        const byId = new Map(showtimes.map((s) => [s.id, s]));
        const validSuggestions = Array.isArray(result?.showtimeIds)
          ? result.showtimeIds
              .filter((id) => typeof id === 'string' && byId.has(id))
              .filter((id, index, arr) => arr.indexOf(id) === index)
              .slice(0, 3)
              .map((id) => toSuggestionDto(byId.get(id)))
          : [];

        const reply =
          typeof result?.reply === 'string' && result.reply.trim()
            ? result.reply.trim()
            : 'Dưới đây là các suất chiếu phù hợp dành cho bạn:';

        return {
          reply,
          suggestions: validSuggestions,
          mode: 'gemini',
        };
      } catch (err) {
        if (logger) {
          logger.warn({ err }, 'Gemini assistant call failed; falling back to local matching');
        }
        return buildFallbackReply(message, showtimes);
      }
    },
  };
}
