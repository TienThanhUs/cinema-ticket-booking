import { assistantChatInputSchema, assistantChatResponseSchema } from '@cinema/shared';

export function registerAssistantOpenApi(registry) {
  registry.registerPath({
    method: 'post',
    path: '/api/v1/assistant/chat',
    operationId: 'assistantChat',
    tags: ['Assistant'],
    summary: 'Hỏi đáp và gợi ý suất chiếu phim bằng AI (Gemini)',
    security: [],
    request: {
      body: {
        content: {
          'application/json': { schema: assistantChatInputSchema },
        },
      },
    },
    responses: {
      200: {
        description: 'Câu trả lời và danh sách suất chiếu gợi ý từ dữ liệu thật',
        content: {
          'application/json': { schema: assistantChatResponseSchema },
        },
      },
      422: { description: 'Câu hỏi không hợp lệ' },
      429: { description: 'Vượt giới hạn tốc độ truy vấn trợ lý AI' },
    },
  });
}
