export async function seed(knex) {
  await knex('concessions')
    .insert([
      {
        id: '321b5cb8-bce9-44c9-a042-58868decd008',
        name: 'Bắp rang bơ',
        description: 'Hộp vừa',
        price: 45000,
        active: true,
      },
      {
        id: '8db01a2f-b832-4055-8d75-434bb67818bb',
        name: 'Nước ngọt',
        description: 'Ly vừa',
        price: 30000,
        active: true,
      },
      {
        id: 'bcb168e4-9b73-49fe-a2b7-24d2567fb1fa',
        name: 'Combo bắp và nước',
        description: 'Một bắp và hai nước',
        price: 95000,
        active: true,
      },
    ])
    .onConflict('id')
    .ignore();
}
