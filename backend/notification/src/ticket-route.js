import { ticketEvent } from '@cinema/shared';
import { HttpError, validated } from '@cinema/shared/server/http';
import { serviceGuard } from '@cinema/shared/server/service-config';

export function mountTicketDelivery(app, { key, publicKey, acceptTicket }) {
  app.post(
    '/internal/v1/tickets',
    serviceGuard({
      key,
      publicKey,
      audience: 'notification',
      scope: 'tickets:send',
    }),
    async (req, res) => {
      const event = validated(ticketEvent, req.body);
      if (!acceptTicket) throw new HttpError(503, 'Chức năng gửi vé chưa được kết nối');
      await acceptTicket(event, { requestId: req.id });
      res.status(202).json({ data: { accepted: true } });
    }
  );
}
