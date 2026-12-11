export function createUsersController({ usersService }) {
  return {
    async listUsers(req, res, next) {
      try {
        const { items, meta } = await usersService.listUsers(req.validated.query);
        return res.status(200).json({ data: items, meta });
      } catch (err) {
        return next(err);
      }
    },

    async getUserById(req, res, next) {
      try {
        const user = await usersService.getUserById(req.validated.params.id);
        return res.status(200).json({ data: user });
      } catch (err) {
        return next(err);
      }
    },

    async createUser(req, res, next) {
      try {
        const user = await usersService.createUser(req.validated.body);
        return res.status(201).json({ data: user });
      } catch (err) {
        return next(err);
      }
    },

    async updateUser(req, res, next) {
      try {
        const user = await usersService.updateUser(
          req.validated.params.id,
          req.validated.body,
          req.user
        );
        return res.status(200).json({ data: user });
      } catch (err) {
        return next(err);
      }
    },
  };
}
