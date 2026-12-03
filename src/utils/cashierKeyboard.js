/**
 * Pure helpers for Cashier POS cart math, item code lookup, Spacebar guard,
 * and Zone-based Arrow key navigation.
 */

export function findMenuItemByCode(menuItems = [], codeQuery) {
  const q = String(codeQuery || '').trim().toLowerCase();
  if (!q) return null;
  return (
    menuItems.find(
      (it) =>
        String(it.item_code || '').trim().toLowerCase() === q ||
        String(it.product_code || '').trim().toLowerCase() === q ||
        String(it.id || '').trim().toLowerCase() === q
    ) || null
  );
}

export function addOrIncrementCartItem(cart = [], menuItem, isAC = false, acSurcharge = 10) {
  const baseRate = Number(menuItem.original_rate ?? menuItem.price ?? 0);
  const effectivePrice = isAC ? baseRate + acSurcharge : baseRate;
  const idx = cart.findIndex((c) => String(c.id) === String(menuItem.id));

  if (idx >= 0) {
    const next = [...cart];
    const existing = next[idx];
    const orig = Number(existing.original_rate ?? baseRate);
    next[idx] = {
      ...existing,
      original_rate: orig,
      price: isAC ? orig + acSurcharge : orig,
      quantity: Number((Number(existing.quantity || 0) + 1).toFixed(3)),
    };
    return { nextCart: next, targetId: String(existing.id) };
  }

  const newEntry = {
    ...menuItem,
    id: menuItem.id,
    name: menuItem.name,
    original_rate: baseRate,
    price: effectivePrice,
    quantity: 1,
  };
  return { nextCart: [...cart, newEntry], targetId: String(newEntry.id) };
}

export function applyAcModeToCart(cart = [], nextIsAC, acSurcharge = 10) {
  return cart.map((item) => {
    const base = Number(item.original_rate ?? item.price ?? 0);
    return {
      ...item,
      original_rate: base,
      price: nextIsAC ? base + acSurcharge : base,
    };
  });
}

export function shouldIgnoreSpacebar({
  hasOpenModal,
  activeElementTag,
  activeAllowSpace,
  activeZone,
  productCodeValue,
}) {
  if (hasOpenModal) return true;
  if (activeAllowSpace === 'true' || activeAllowSpace === true) return true;
  // Zone 2 is Item Description Search input
  if (String(activeZone) === '2') return true;
  // Zone 1 is Product Code input: ignore space only when it has non-empty text
  if (String(activeZone) === '1' && String(productCodeValue || '').length > 0) return true;
  // Any text input/textarea explicitly allowing spaces or non-zone text inputs (like customer name)
  if (activeElementTag === 'TEXTAREA') return true;
  return false;
}

export function resolveNextZone(currentZone, direction, minZone = 0, maxZone = 5) {
  if (currentZone == null || Number.isNaN(Number(currentZone))) {
    return direction === 'down' ? 1 : 0;
  }
  const z = Number(currentZone);
  if (direction === 'down') return Math.min(maxZone, z + 1);
  if (direction === 'up') return Math.max(minZone, z - 1);
  return z;
}
