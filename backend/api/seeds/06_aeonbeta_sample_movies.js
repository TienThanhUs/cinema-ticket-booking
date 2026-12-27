import { randomUUID } from 'node:crypto';
import { seedCatalogIds } from './02_catalog.js';

const AEON_GENRE_IDS = {
  family: '22222222-2222-4222-8222-222222222311',
  action: '22222222-2222-4222-8222-222222222312',
  horror: '22222222-2222-4222-8222-222222222313',
  scifi: seedCatalogIds.genres.scifi,
  psychology: '22222222-2222-4222-8222-222222222315',
};

const AEON_MOVIES = [
  {
    id: '22222222-2222-4222-8222-222222222211',
    title: 'Phim Angry Birds 3',
    slug: 'phim-angry-birds-3',
    poster_url:
      'https://aeon-ticket-bucket-apac-p01.s3.ap-southeast-1.amazonaws.com/2026/12/18/movie/d051847da1414fb0a5b8f55c4a7ad98a.png',
    age_rating: 'P',
    duration_minutes: 98,
    release_date: '2027-01-01',
    language: 'Tiếng Anh (Phụ đề / Lồng tiếng)',
    synopsis:
      'Dịp lễ này, Red sẽ phải đối đầu với thử thách nhọc nhằn nhất đời mình: vừa học cách làm cha, vừa giải cứu thế giới!',
    genreIds: [AEON_GENRE_IDS.family],
  },
  {
    id: '22222222-2222-4222-8222-222222222212',
    title: 'Jumanji: Thế Giới Đảo Chiều',
    slug: 'jumanji-the-gioi-dao-chieu',
    poster_url:
      'https://aeon-ticket-bucket-apac-p01.s3.ap-southeast-1.amazonaws.com/2026/12/14/movie/0e069b0b7ac847ff9f6d21bc5c16a611.jpg',
    age_rating: 'T13',
    duration_minutes: 120,
    release_date: '2026-12-25',
    language: 'Tiếng Anh (Phụ đề Việt)',
    synopsis:
      'Giáng sinh năm nay, Dwayne Johnson, Kevin Hart, Jack Black và Karen Gillan sẽ tái hợp trong JUMANJI: THẾ GIỚI ĐẢO CHIỀU, phần phim cuối cùng khép lại bộ ba phiêu lưu hành động hài hước được yêu mến trên toàn thế giới. Lần này, Jumanji vượt khỏi màn hình máy chơi game, mang sự hỗn loạn tràn vào thế giới thực.',
    genreIds: [AEON_GENRE_IDS.action],
  },
  {
    id: '22222222-2222-4222-8222-222222222213',
    title: 'Huyết Thống',
    slug: 'huyet-thong',
    poster_url:
      'https://aeon-ticket-bucket-apac-p01.s3.ap-southeast-1.amazonaws.com/2026/10/13/Movie/ff5178d6-8ad8-4a3f-8594-c6d079045e3b.jpg',
    age_rating: 'T18',
    duration_minutes: 105,
    release_date: '2026-12-25',
    language: 'Tiếng Việt',
    synopsis:
      'Đánh dấu sự trở lại của bộ đôi Quách Ngọc Ngoan và Quang Tuấn, Huyết Thống mang đến một câu chuyện kinh dị tâm linh vừa quỷ dị, ám ảnh, vừa chất chứa những cảm xúc sâu sắc xoay quanh hai chữ "huyết thống".',
    genreIds: [AEON_GENRE_IDS.horror],
  },
  {
    id: '22222222-2222-4222-8222-222222222214',
    title: 'Avengers: Ngày Tận Thế',
    slug: 'avengers-ngay-tan-the',
    poster_url:
      'https://aeon-ticket-bucket-apac-p01.s3.ap-southeast-1.amazonaws.com/2026/12/09/movie/c9b850641dc1426a96b7dd902c953b51.jpg',
    age_rating: 'T13',
    duration_minutes: 150,
    release_date: '2026-12-18',
    language: 'Tiếng Anh (Phụ đề Việt)',
    synopsis:
      'Avengers: Doomsday theo chân những người hùng được yêu mến đến từ ba vũ trụ khác nhau, khi họ bị cuốn vào một hành trình va chạm sinh tử và phải đối mặt với một mối đe dọa mang tính sống còn chưa từng có trong lịch sử.',
    genreIds: [AEON_GENRE_IDS.action, seedCatalogIds.genres.scifi],
  },
  {
    id: '22222222-2222-4222-8222-222222222215',
    title: 'Dune: Hành Tinh Cát - Phần Ba',
    slug: 'dune-hanh-tinh-cat-phan-ba',
    poster_url:
      'https://aeon-ticket-bucket-apac-p01.s3.ap-southeast-1.amazonaws.com/2026/10/28/Movie/8f71a7b1-65dd-4bb3-afc8-11ee3a984e6f.jpg',
    age_rating: 'T16',
    duration_minutes: 150,
    release_date: '2026-12-18',
    language: 'Tiếng Anh (Phụ đề Việt)',
    synopsis:
      'Dune: Hành Tinh Cát - Phần Ba lấy bối cảnh gần hai thập kỷ sau khi Paul Atreides nắm quyền kiểm soát Đế chế. Bị ám ảnh bởi viễn cảnh Đế chế sụp đổ, Paul bị cuốn vào một âm mưu hủy diệt và phải đối diện với cái giá thực sự của quyền lực.',
    genreIds: [seedCatalogIds.genres.scifi, AEON_GENRE_IDS.action],
  },
  {
    id: '22222222-2222-4222-8222-222222222216',
    title: 'Pororo: Giải Cứu Lâu Đài Bánh Kẹo',
    slug: 'pororo-giai-cuu-lau-dai-banh-keo',
    poster_url:
      'https://aeon-ticket-bucket-apac-p01.s3.ap-southeast-1.amazonaws.com/2026/11/27/movie/4f75157dd2e644f3825d981deee273c9.jpg',
    age_rating: 'P',
    duration_minutes: 67,
    release_date: '2026-12-11',
    language: 'Tiếng Việt (Lồng tiếng)',
    synopsis:
      'Giáng sinh đứng trước nguy cơ biến mất khi ông già Noel bị phù thủy thỏ Bunny biến thành búp bê. Pororo cùng những người bạn bước vào chuyến phiêu lưu đầy màu sắc đến vương quốc bánh kẹo để giải cứu Giáng sinh.',
    genreIds: [AEON_GENRE_IDS.family],
  },
  {
    id: '22222222-2222-4222-8222-222222222217',
    title: 'Mẹ Mìn: Giao Kèo Với Quỷ',
    slug: 'me-min-giao-keo-voi-quy',
    poster_url:
      'https://aeon-ticket-bucket-apac-p01.s3.ap-southeast-1.amazonaws.com/2026/11/30/movie/13752ea106294068ab9ad84da5c5deba.jpg',
    age_rating: 'T18',
    duration_minutes: 113,
    release_date: '2026-12-02',
    language: 'Tiếng Việt',
    synopsis:
      'MẸ MÌN – một nhân vật bí ẩn – có khả năng ban phát điều ước cho mọi người, nhưng điều ước nào cũng sẽ đi kèm điều kiện của nó.',
    genreIds: [AEON_GENRE_IDS.psychology, AEON_GENRE_IDS.horror],
  },
  {
    id: '22222222-2222-4222-8222-222222222218',
    title: 'David: Cậu Bé Chăn Cừu',
    slug: 'david-cau-be-chan-cuu',
    poster_url:
      'https://aeon-ticket-bucket-apac-p01.s3.ap-southeast-1.amazonaws.com/2026/12/12/movie/a241d321b053476da949c203084f969d.jpg',
    age_rating: 'K',
    duration_minutes: 109,
    release_date: '2026-12-25',
    language: 'Tiếng Anh (Phụ đề / Lồng tiếng)',
    synopsis:
      'Từ những khúc ca của người mẹ đến cuộc đối đầu với Goliath, hành trình của David – từ cậu bé chăn cừu bình dị trở thành vị vua được xức dầu – là hành trình vượt qua thử thách về đức tin, lòng dũng cảm và tình yêu.',
    genreIds: [AEON_GENRE_IDS.family],
  },
];

function vietnamDateTime(daysFromNow, hour, minute = 0) {
  const base = new Date(Date.now() + daysFromNow * 24 * 60 * 60 * 1000);
  const datePart = base.toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
  const hh = String(hour).padStart(2, '0');
  const mm = String(minute).padStart(2, '0');
  return new Date(`${datePart}T${hh}:${mm}:00+07:00`);
}

async function buildSeatsForShowtime(knex, showtime) {
  const [seats, prices] = await Promise.all([
    knex('room_seats')
      .where('room_id', showtime.room_id)
      .orderBy([{ column: 'row_label' }, { column: 'col_number' }]),
    knex('pricing_rules')
      .where('cinema_id', showtime.cinema_id)
      .where('format', showtime.format)
      .select('seat_type', 'unit_price'),
  ]);
  const priceBySeatType = new Map(prices.map((row) => [row.seat_type, row.unit_price]));

  return seats.map((seat) => {
    const price = priceBySeatType.get(seat.seat_type);
    if (!Number.isInteger(price)) {
      throw new Error(`Missing ${showtime.format} pricing for seat type ${seat.seat_type}`);
    }
    return {
      id: randomUUID(),
      showtime_id: showtime.id,
      seat_code: seat.seat_code,
      row_label: seat.row_label,
      col_number: seat.col_number,
      seat_type: seat.seat_type,
      couple_group: seat.couple_group,
      price,
      is_blocked: seat.is_blocked,
    };
  });
}

export async function seed(knex) {
  await knex('genres')
    .insert([
      { id: AEON_GENRE_IDS.family, name: 'Gia đình / Thiếu nhi', slug: 'gia-dinh-thieu-nhi' },
      { id: AEON_GENRE_IDS.action, name: 'Hành động / Phiêu lưu', slug: 'hanh-dong-phieu-luu' },
      { id: AEON_GENRE_IDS.horror, name: 'Kinh dị / Giật gân', slug: 'kinh-di-giat-gan' },
      { id: seedCatalogIds.genres.scifi, name: 'Khoa học viễn tưởng', slug: 'khoa-hoc-vien-tuong' },
      { id: AEON_GENRE_IDS.psychology, name: 'Tâm lý / Đời sống', slug: 'tam-ly-doi-song' },
    ])
    .onConflict('id')
    .merge();

  await knex('movies')
    .insert(
      AEON_MOVIES.map(({ genreIds: _genreIds, ...movie }) => ({
        ...movie,
        status: 'published',
      }))
    )
    .onConflict('id')
    .merge();

  const movieGenres = AEON_MOVIES.flatMap((movie) =>
    movie.genreIds.map((genreId) => ({
      movie_id: movie.id,
      genre_id: genreId,
    }))
  );
  await knex('movie_genres').insert(movieGenres).onConflict(['movie_id', 'genre_id']).ignore();

  const extraPricing = [
    {
      cinema_id: seedCatalogIds.cinemas.dongKhoi,
      format: '2d',
      seat_type: 'standard',
      unit_price: 85000,
    },
    {
      cinema_id: seedCatalogIds.cinemas.dongKhoi,
      format: '2d',
      seat_type: 'vip',
      unit_price: 105000,
    },
    {
      cinema_id: seedCatalogIds.cinemas.dongKhoi,
      format: '2d',
      seat_type: 'couple',
      unit_price: 125000,
    },
    {
      cinema_id: seedCatalogIds.cinemas.dongKhoi,
      format: '3d',
      seat_type: 'standard',
      unit_price: 110000,
    },
    {
      cinema_id: seedCatalogIds.cinemas.dongKhoi,
      format: '3d',
      seat_type: 'vip',
      unit_price: 135000,
    },
    {
      cinema_id: seedCatalogIds.cinemas.dongKhoi,
      format: '3d',
      seat_type: 'couple',
      unit_price: 155000,
    },
    {
      cinema_id: seedCatalogIds.cinemas.suVanHanh,
      format: '3d',
      seat_type: 'standard',
      unit_price: 95000,
    },
    {
      cinema_id: seedCatalogIds.cinemas.suVanHanh,
      format: '3d',
      seat_type: 'vip',
      unit_price: 115000,
    },
    {
      cinema_id: seedCatalogIds.cinemas.suVanHanh,
      format: '3d',
      seat_type: 'couple',
      unit_price: 135000,
    },
  ];
  await knex('pricing_rules')
    .insert(extraPricing)
    .onConflict(['cinema_id', 'format', 'seat_type'])
    .merge(['unit_price', 'updated_at']);

  const dongKhoi = {
    cinema_id: seedCatalogIds.cinemas.dongKhoi,
    cinema_name: 'CGV Vincom Đồng Khởi',
    room_id: seedCatalogIds.rooms.imax01,
    screen_name: 'Phòng IMAX 01',
  };
  const suVanHanh = {
    cinema_id: seedCatalogIds.cinemas.suVanHanh,
    cinema_name: 'CGV Sư Vạn Hạnh',
    room_id: seedCatalogIds.rooms.room03,
    screen_name: 'Phòng 03',
  };

  const showtimeSpecs = [
    {
      id: '11111111-1111-4111-8111-111111111201',
      movie: AEON_MOVIES[3],
      venue: dongKhoi,
      format: 'imax',
      starts_at: vietnamDateTime(0, 19, 30),
    },
    {
      id: '11111111-1111-4111-8111-111111111202',
      movie: AEON_MOVIES[4],
      venue: dongKhoi,
      format: 'imax',
      starts_at: vietnamDateTime(1, 20, 0),
    },
    {
      id: '11111111-1111-4111-8111-111111111203',
      movie: AEON_MOVIES[1],
      venue: dongKhoi,
      format: '3d',
      starts_at: vietnamDateTime(1, 14, 30),
    },
    {
      id: '11111111-1111-4111-8111-111111111204',
      movie: AEON_MOVIES[0],
      venue: suVanHanh,
      format: '2d',
      starts_at: vietnamDateTime(1, 10, 0),
    },
    {
      id: '11111111-1111-4111-8111-111111111205',
      movie: AEON_MOVIES[2],
      venue: suVanHanh,
      format: '2d',
      starts_at: vietnamDateTime(0, 21, 15),
    },
    {
      id: '11111111-1111-4111-8111-111111111206',
      movie: AEON_MOVIES[5],
      venue: suVanHanh,
      format: '2d',
      starts_at: vietnamDateTime(1, 9, 30),
    },
    {
      id: '11111111-1111-4111-8111-111111111207',
      movie: AEON_MOVIES[6],
      venue: dongKhoi,
      format: '2d',
      starts_at: vietnamDateTime(1, 22, 0),
    },
    {
      id: '11111111-1111-4111-8111-111111111208',
      movie: AEON_MOVIES[7],
      venue: suVanHanh,
      format: '3d',
      starts_at: vietnamDateTime(2, 15, 0),
    },
    {
      id: '11111111-1111-4111-8111-111111111209',
      movie: AEON_MOVIES[3],
      venue: suVanHanh,
      format: '2d',
      starts_at: vietnamDateTime(2, 19, 0),
    },
    {
      id: '11111111-1111-4111-8111-111111111210',
      movie: AEON_MOVIES[4],
      venue: suVanHanh,
      format: '3d',
      starts_at: vietnamDateTime(2, 21, 0),
    },
  ];

  for (const spec of showtimeSpecs) {
    const record = {
      id: spec.id,
      movie_id: spec.movie.id,
      room_id: spec.venue.room_id,
      cinema_id: spec.venue.cinema_id,
      format: spec.format,
      movie_title: spec.movie.title,
      cinema_name: spec.venue.cinema_name,
      screen_name: spec.venue.screen_name,
      starts_at: spec.starts_at,
      status: 'on_sale',
    };

    const existing = await knex('showtimes').where('id', record.id).first('id');
    if (existing) {
      await knex('showtimes')
        .where('id', record.id)
        .update({
          ...record,
          updated_at: knex.fn.now(),
        });
    } else {
      await knex('showtimes').insert(record);
    }

    const [{ count }] = await knex('showtime_seats').where('showtime_id', record.id).count('*');
    if (Number(count) === 0) {
      await knex('showtime_seats').insert(await buildSeatsForShowtime(knex, record));
    }
  }
}
