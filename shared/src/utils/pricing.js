export function calculateTicketPricing({ cinemaId, format, seats, pricingRules }) {
  if (!Array.isArray(seats) || seats.length === 0) {
    throw new Error('Cần có ít nhất một ghế để tính giá');
  }

  const prices = new Map(
    pricingRules
      .filter((rule) => rule.cinemaId === cinemaId && rule.format === format)
      .map((rule) => [rule.seatType, rule.unitPrice])
  );

  const lineItems = seats.map((seat) => {
    const unitPrice = prices.get(seat.seatType);
    if (!Number.isInteger(unitPrice) || unitPrice < 0) {
      throw new Error(`Chưa cấu hình giá cho loại ghế ${seat.seatType} ở định dạng ${format}`);
    }
    return {
      seatCode: seat.seatCode,
      seatType: seat.seatType,
      unitPrice,
    };
  });

  return {
    lineItems,
    total: lineItems.reduce((sum, item) => sum + item.unitPrice, 0),
  };
}
