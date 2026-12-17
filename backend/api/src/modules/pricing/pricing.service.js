import { HttpError } from '@cinema/shared/server/http';

function mapError(error) {
  if (error?.code === '23505')
    return new HttpError(409, 'Bảng giá cho cụm rạp, định dạng và loại ghế này đã tồn tại');
  if (error?.code === '23503') return new HttpError(409, 'Dữ liệu bảng giá đang được sử dụng');
  return error;
}

export function createPricingService({ pricingRepo }) {
  async function validateCinema(input) {
    if (!(await pricingRepo.cinemaExists(input.cinemaId)))
      throw new HttpError(422, 'Cụm rạp không tồn tại hoặc đang ngừng hoạt động');
  }
  return {
    list(query, options) {
      return pricingRepo.list(query, options);
    },
    async create(input) {
      await validateCinema(input);
      try {
        return await pricingRepo.create(input);
      } catch (error) {
        throw mapError(error);
      }
    },
    async update(id, input) {
      await validateCinema(input);
      try {
        const rule = await pricingRepo.update(id, input);
        if (!rule) throw new HttpError(404, 'Không tìm thấy bảng giá');
        return rule;
      } catch (error) {
        throw mapError(error);
      }
    },
    async delete(id) {
      try {
        if (!(await pricingRepo.delete(id))) throw new HttpError(404, 'Không tìm thấy bảng giá');
      } catch (error) {
        throw mapError(error);
      }
    },
  };
}
