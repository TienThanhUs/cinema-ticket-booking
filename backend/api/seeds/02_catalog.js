export const seedCatalogIds = {
  movies: {
    daoPhoPiano: '22222222-2222-4222-8222-222222222201',
    mai: '22222222-2222-4222-8222-222222222202',
    latMat7: '22222222-2222-4222-8222-222222222203',
    dune2: '22222222-2222-4222-8222-222222222204',
  },
  genres: {
    drama: '22222222-2222-4222-8222-222222222301',
    romance: '22222222-2222-4222-8222-222222222302',
    history: '22222222-2222-4222-8222-222222222303',
    family: '22222222-2222-4222-8222-222222222304',
    scifi: '22222222-2222-4222-8222-222222222305',
  },
  cinemas: {
    dongKhoi: '22222222-2222-4222-8222-222222222401',
    suVanHanh: '22222222-2222-4222-8222-222222222402',
  },
  rooms: {
    imax01: '22222222-2222-4222-8222-222222222501',
    room03: '22222222-2222-4222-8222-222222222502',
  },
};

function roomSeats(roomId) {
  const rows = [
    { label: 'A', cols: 10, type: 'standard' },
    { label: 'B', cols: 10, type: 'standard' },
    { label: 'C', cols: 10, type: 'standard' },
    { label: 'D', cols: 10, type: 'standard' },
    { label: 'E', cols: 10, type: 'vip' },
    { label: 'F', cols: 10, type: 'vip' },
    { label: 'G', cols: 10, type: 'vip' },
    { label: 'H', cols: 8, type: 'couple' },
  ];

  return rows.flatMap((row) =>
    Array.from({ length: row.cols }, (_, index) => {
      const col = index + 1;
      const pairIndex = Math.ceil(col / 2);
      return {
        room_id: roomId,
        seat_code: `${row.label}${col}`,
        row_label: row.label,
        col_number: col,
        seat_type: row.type,
        couple_group:
          row.type === 'couple'
            ? `${row.label}${pairIndex * 2 - 1}-${row.label}${pairIndex * 2}`
            : null,
        is_blocked: false,
      };
    })
  );
}

export async function seed(knex) {
  await knex('movies')
    .insert([
      {
        id: seedCatalogIds.movies.daoPhoPiano,
        title: 'Đào, Phở và Piano',
        slug: 'dao-pho-va-piano',
        synopsis: 'Câu chuyện trong những ngày cuối của trận chiến tại Hà Nội.',
        poster_url: '/posters/dao-pho-va-piano.svg',
        duration_minutes: 100,
        age_rating: 'T13',
        language: 'Tiếng Việt',
        status: 'published',
      },
      {
        id: seedCatalogIds.movies.mai,
        title: 'Mai',
        slug: 'mai',
        synopsis: 'Câu chuyện về tình yêu, gia đình và những lựa chọn trong cuộc sống.',
        poster_url: '/posters/mai.svg',
        duration_minutes: 131,
        age_rating: 'T18',
        language: 'Tiếng Việt',
        status: 'published',
      },
      {
        id: seedCatalogIds.movies.latMat7,
        title: 'Lật Mặt 7: Một Điều Ước',
        slug: 'lat-mat-7-mot-dieu-uoc',
        synopsis: 'Hành trình cảm động về tình mẫu tử và mái ấm gia đình qua năm người con.',
        poster_url: '/posters/lat-mat-7.svg',
        duration_minutes: 138,
        age_rating: 'K',
        language: 'Tiếng Việt',
        status: 'published',
      },
      {
        id: seedCatalogIds.movies.dune2,
        title: 'Dune: Hành Tinh Cát - Phần Hai',
        slug: 'dune-hanh-tinh-cat-phan-hai',
        synopsis: 'Paul Atreides sát cánh cùng người Fremen trên sa mạc Arrakis để giành lại công lý.',
        poster_url: '/posters/dune-2.svg',
        duration_minutes: 166,
        age_rating: 'T16',
        language: 'Tiếng Anh (Phụ đề Việt)',
        status: 'published',
      },
    ])
    .onConflict('id')
    .merge();

  await knex('genres')
    .insert([
      { id: seedCatalogIds.genres.drama, name: 'Chính kịch', slug: 'chinh-kich' },
      { id: seedCatalogIds.genres.romance, name: 'Tình cảm', slug: 'tinh-cam' },
      { id: seedCatalogIds.genres.history, name: 'Lịch sử', slug: 'lich-su' },
      { id: seedCatalogIds.genres.family, name: 'Gia đình', slug: 'gia-dinh' },
      { id: seedCatalogIds.genres.scifi, name: 'Khoa học viễn tưởng', slug: 'khoa-hoc-vien-tuong' },
    ])
    .onConflict('id')
    .merge();

  await knex('movie_genres')
    .insert([
      { movie_id: seedCatalogIds.movies.daoPhoPiano, genre_id: seedCatalogIds.genres.drama },
      { movie_id: seedCatalogIds.movies.daoPhoPiano, genre_id: seedCatalogIds.genres.history },
      { movie_id: seedCatalogIds.movies.mai, genre_id: seedCatalogIds.genres.drama },
      { movie_id: seedCatalogIds.movies.mai, genre_id: seedCatalogIds.genres.romance },
      { movie_id: seedCatalogIds.movies.latMat7, genre_id: seedCatalogIds.genres.drama },
      { movie_id: seedCatalogIds.movies.latMat7, genre_id: seedCatalogIds.genres.family },
      { movie_id: seedCatalogIds.movies.dune2, genre_id: seedCatalogIds.genres.scifi },
      { movie_id: seedCatalogIds.movies.dune2, genre_id: seedCatalogIds.genres.drama },
    ])
    .onConflict(['movie_id', 'genre_id'])
    .ignore();

  await knex('cinemas')
    .insert([
      {
        id: seedCatalogIds.cinemas.dongKhoi,
        name: 'CGV Vincom Đồng Khởi',
        slug: 'cgv-vincom-dong-khoi',
        address: '72 Lê Thánh Tôn, Bến Nghé',
        city: 'Thành phố Hồ Chí Minh',
        status: 'active',
      },
      {
        id: seedCatalogIds.cinemas.suVanHanh,
        name: 'CGV Sư Vạn Hạnh',
        slug: 'cgv-su-van-hanh',
        address: 'Tầng 6, Vạn Hạnh Mall, 11 Sư Vạn Hạnh',
        city: 'Thành phố Hồ Chí Minh',
        status: 'active',
      },
    ])
    .onConflict('id')
    .merge();

  await knex('rooms')
    .insert([
      {
        id: seedCatalogIds.rooms.imax01,
        cinema_id: seedCatalogIds.cinemas.dongKhoi,
        name: 'Phòng IMAX 01',
        screen_type: 'imax',
        status: 'active',
      },
      {
        id: seedCatalogIds.rooms.room03,
        cinema_id: seedCatalogIds.cinemas.suVanHanh,
        name: 'Phòng 03',
        screen_type: 'standard',
        status: 'active',
      },
    ])
    .onConflict('id')
    .merge();

  for (const roomId of Object.values(seedCatalogIds.rooms)) {
    await knex('room_seats')
      .insert(roomSeats(roomId))
      .onConflict(['room_id', 'seat_code'])
      .ignore();
  }

  const pricing = [
    {
      cinema_id: seedCatalogIds.cinemas.dongKhoi,
      format: 'imax',
      seat_type: 'standard',
      unit_price: 125000,
    },
    {
      cinema_id: seedCatalogIds.cinemas.dongKhoi,
      format: 'imax',
      seat_type: 'vip',
      unit_price: 155000,
    },
    {
      cinema_id: seedCatalogIds.cinemas.dongKhoi,
      format: 'imax',
      seat_type: 'couple',
      unit_price: 180000,
    },
    {
      cinema_id: seedCatalogIds.cinemas.suVanHanh,
      format: '2d',
      seat_type: 'standard',
      unit_price: 75000,
    },
    {
      cinema_id: seedCatalogIds.cinemas.suVanHanh,
      format: '2d',
      seat_type: 'vip',
      unit_price: 95000,
    },
    {
      cinema_id: seedCatalogIds.cinemas.suVanHanh,
      format: '2d',
      seat_type: 'couple',
      unit_price: 110000,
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
      unit_price: 120000,
    },
    {
      cinema_id: seedCatalogIds.cinemas.suVanHanh,
      format: '3d',
      seat_type: 'couple',
      unit_price: 140000,
    },
  ];

  await knex('pricing_rules')
    .insert(pricing)
    .onConflict(['cinema_id', 'format', 'seat_type'])
    .merge(['unit_price', 'updated_at']);
}
