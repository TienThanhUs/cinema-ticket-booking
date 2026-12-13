export function cartReducer(state, action) {
  if (action.type !== 'quantity') return state;
  const quantity = Number(action.quantity);
  return {
    ...state,
    [action.id]: Number.isInteger(quantity) ? Math.max(0, Math.min(20, quantity)) : 0,
  };
}

export function priceSelection(state, items) {
  return items
    .filter((item) => state[item.id] > 0)
    .map((item) => ({
      concessionId: item.id,
      quantity: state[item.id],
      subtotal: state[item.id] * item.price,
    }));
}
