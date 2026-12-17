import {
  listPricingRulesQuerySchema,
  pricingRuleDtoSchema,
  pricingRuleIdParamSchema,
  pricingRuleInputSchema,
} from '@cinema/shared';
import { z } from 'zod';

const listResponse = z.object({
  data: z.array(pricingRuleDtoSchema),
  meta: z.object({
    page: z.number().int(),
    pageSize: z.number().int(),
    total: z.number().int(),
    totalPages: z.number().int(),
  }),
});
const detailResponse = z.object({ data: pricingRuleDtoSchema });
const problem = (description) => ({
  description,
  content: {
    'application/problem+json': {
      schema: z.object({
        type: z.string(),
        title: z.string(),
        status: z.number().int(),
        detail: z.string().optional(),
      }),
    },
  },
});
const bearer = [{ bearerAuth: [] }];

export function registerPricingOpenApi(registry) {
  registry.registerPath({
    method: 'get',
    path: '/api/v1/admin/pricing',
    operationId: 'listPricingRules',
    tags: ['Pricing'],
    summary: 'Lọc và phân trang bảng giá theo cụm rạp, định dạng, loại ghế',
    security: bearer,
    request: { query: listPricingRulesQuerySchema },
    responses: {
      200: {
        description: 'Danh sách bảng giá',
        content: { 'application/json': { schema: listResponse } },
      },
    },
  });
  registry.registerPath({
    method: 'post',
    path: '/api/v1/admin/pricing',
    operationId: 'createPricingRule',
    tags: ['Pricing'],
    summary: 'Tạo đơn giá ghế theo cụm rạp và định dạng',
    security: bearer,
    request: { body: { content: { 'application/json': { schema: pricingRuleInputSchema } } } },
    responses: {
      201: {
        description: 'Đơn giá đã tạo',
        content: { 'application/json': { schema: detailResponse } },
      },
      409: problem('Đơn giá cho tổ hợp này đã tồn tại'),
      422: problem('Cụm rạp không hợp lệ'),
    },
  });
  registry.registerPath({
    method: 'put',
    path: '/api/v1/admin/pricing/{id}',
    operationId: 'updatePricingRule',
    tags: ['Pricing'],
    summary: 'Cập nhật đơn giá',
    security: bearer,
    request: {
      params: pricingRuleIdParamSchema,
      body: { content: { 'application/json': { schema: pricingRuleInputSchema } } },
    },
    responses: {
      200: {
        description: 'Đơn giá đã cập nhật',
        content: { 'application/json': { schema: detailResponse } },
      },
      404: problem('Không tìm thấy đơn giá'),
      409: problem('Đơn giá bị trùng'),
    },
  });
  registry.registerPath({
    method: 'delete',
    path: '/api/v1/admin/pricing/{id}',
    operationId: 'deletePricingRule',
    tags: ['Pricing'],
    summary: 'Xóa đơn giá',
    security: bearer,
    request: { params: pricingRuleIdParamSchema },
    responses: { 204: { description: 'Đơn giá đã xóa' }, 404: problem('Không tìm thấy đơn giá') },
  });
}
