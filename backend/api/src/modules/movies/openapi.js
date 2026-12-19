import {
  genreDtoSchema,
  listGenresQuerySchema,
  listMoviesQuerySchema,
  movieIdentifierParamSchema,
  movieDtoSchema,
  movieIdParamSchema,
  movieInputSchema,
  movieSlugParamSchema,
} from '@cinema/shared';
import { z } from 'zod';

const movieResponse = z.object({ data: movieDtoSchema });
const movieListResponse = z.object({
  data: z.array(movieDtoSchema),
  meta: z.object({
    page: z.number().int(),
    pageSize: z.number().int(),
    total: z.number().int(),
    totalPages: z.number().int(),
  }),
});
const problemResponse = (description) => ({
  description,
  content: {
    'application/problem+json': {
      schema: z.object({
        type: z.string(),
        title: z.string(),
        status: z.number().int(),
        detail: z.string().optional(),
        code: z.string().optional(),
      }),
    },
  },
});
const bearerSecurity = [{ bearerAuth: [] }];

export function registerMovieOpenApi(registry) {
  registry.registerPath({
    method: 'get',
    path: '/api/v1/share/movies/{slug}',
    operationId: 'renderMovieSharePage',
    tags: ['Movies'],
    summary: 'Render trang chia sẻ phim phía máy chủ cùng metadata Open Graph',
    security: [],
    request: { params: movieSlugParamSchema },
    responses: {
      200: {
        description: 'HTML trang phim đã render',
        content: { 'text/html': { schema: z.string() } },
      },
      404: { description: 'Không tìm thấy phim', content: { 'text/html': { schema: z.string() } } },
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/v1/genres',
    operationId: 'listGenres',
    tags: ['Movies'],
    summary: 'Danh sách thể loại phim',
    security: [],
    request: { query: listGenresQuerySchema },
    responses: {
      200: {
        description: 'Danh sách thể loại có phân trang',
        content: {
          'application/json': {
            schema: z.object({
              data: z.array(genreDtoSchema),
              meta: z.object({
                page: z.number().int(),
                pageSize: z.number().int(),
                total: z.number().int(),
                totalPages: z.number().int(),
              }),
            }),
          },
        },
      },
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/v1/movies',
    operationId: 'listPublishedMovies',
    tags: ['Movies'],
    summary: 'Tìm kiếm và phân trang phim đã phát hành',
    security: [],
    request: { query: listMoviesQuerySchema },
    responses: {
      200: {
        description: 'Danh sách phim công khai',
        content: { 'application/json': { schema: movieListResponse } },
      },
      422: problemResponse('Tham số truy vấn không hợp lệ'),
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/v1/movies/{identifier}',
    operationId: 'getPublishedMovieByIdentifier',
    tags: ['Movies'],
    summary: 'Xem phim đã phát hành theo slug hoặc UUID',
    security: [],
    request: { params: movieIdentifierParamSchema },
    responses: {
      200: {
        description: 'Thông tin phim công khai',
        content: { 'application/json': { schema: movieResponse } },
      },
      404: problemResponse('Không tìm thấy phim'),
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/v1/admin/movies',
    operationId: 'listMoviesAdmin',
    tags: ['Movies'],
    summary: 'Liệt kê phim trong trang quản trị',
    security: bearerSecurity,
    request: { query: listMoviesQuerySchema },
    responses: {
      200: {
        description: 'Danh sách phim quản trị',
        content: { 'application/json': { schema: movieListResponse } },
      },
      401: problemResponse('Chưa xác thực'),
      403: problemResponse('Không có quyền quản lý phim'),
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/admin/movies',
    operationId: 'createMovie',
    tags: ['Movies'],
    summary: 'Tạo phim mới',
    security: bearerSecurity,
    request: { body: { content: { 'application/json': { schema: movieInputSchema } } } },
    responses: {
      201: {
        description: 'Phim đã được tạo',
        content: { 'application/json': { schema: movieResponse } },
      },
      409: problemResponse('Slug phim đã được sử dụng'),
      422: problemResponse('Dữ liệu phim không hợp lệ'),
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/v1/admin/movies/{id}',
    operationId: 'getMovieAdmin',
    tags: ['Movies'],
    summary: 'Lấy chi tiết phim trong trang quản trị',
    security: bearerSecurity,
    request: { params: movieIdParamSchema },
    responses: {
      200: {
        description: 'Thông tin phim',
        content: { 'application/json': { schema: movieResponse } },
      },
      404: problemResponse('Không tìm thấy phim'),
    },
  });

  registry.registerPath({
    method: 'put',
    path: '/api/v1/admin/movies/{id}',
    operationId: 'updateMovie',
    tags: ['Movies'],
    summary: 'Cập nhật phim',
    security: bearerSecurity,
    request: {
      params: movieIdParamSchema,
      body: { content: { 'application/json': { schema: movieInputSchema } } },
    },
    responses: {
      200: {
        description: 'Phim đã được cập nhật',
        content: { 'application/json': { schema: movieResponse } },
      },
      404: problemResponse('Không tìm thấy phim'),
      409: problemResponse('Slug phim đã được sử dụng'),
      422: problemResponse('Dữ liệu phim không hợp lệ'),
    },
  });

  registry.registerPath({
    method: 'delete',
    path: '/api/v1/admin/movies/{id}',
    operationId: 'archiveMovie',
    tags: ['Movies'],
    summary: 'Lưu trữ phim',
    security: bearerSecurity,
    request: { params: movieIdParamSchema },
    responses: {
      204: { description: 'Phim đã được lưu trữ' },
      404: problemResponse('Không tìm thấy phim'),
    },
  });
}
