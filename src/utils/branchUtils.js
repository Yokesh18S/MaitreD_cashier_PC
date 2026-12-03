/**
 * Central Branch & Hotel Branding Configuration
 * All values are loaded from environment variables (.env) with clean generic fallbacks.
 * Zero hardcoded previous-hotel IDs, names, addresses, GSTIN/FSSAI, or credentials.
 */

const DEFAULT_RESTAURANT_ID = process.env.EXPO_PUBLIC_RESTAURANT_ID || 'hotel-branch-001';
const DEFAULT_HOTEL_NAME = process.env.EXPO_PUBLIC_HOTEL_NAME || 'New Hotel';
const DEFAULT_BRANCH_NAME = process.env.EXPO_PUBLIC_BRANCH_NAME || 'Main Branch';
const DEFAULT_ADDRESS = process.env.EXPO_PUBLIC_HOTEL_ADDRESS || '123 Hospitality Avenue, City Center';
const DEFAULT_PHONE = process.env.EXPO_PUBLIC_HOTEL_PHONE || '+910000000000';
const DEFAULT_GSTIN = process.env.EXPO_PUBLIC_HOTEL_GSTIN || '';
const DEFAULT_FSSAI = process.env.EXPO_PUBLIC_HOTEL_FSSAI || '';
const DEFAULT_AC_SURCHARGE = Number(process.env.EXPO_PUBLIC_AC_SURCHARGE || 10);

export const BRANCH_CONFIGS = [
  {
    id: DEFAULT_RESTAURANT_ID,
    name: DEFAULT_HOTEL_NAME,
    branchName: DEFAULT_BRANCH_NAME,
    address: DEFAULT_ADDRESS,
    phone: DEFAULT_PHONE,
    gstin: DEFAULT_GSTIN,
    fssai: DEFAULT_FSSAI,
    acSurcharge: Number.isFinite(DEFAULT_AC_SURCHARGE) ? DEFAULT_AC_SURCHARGE : 10,
  },
];

let runtimeBranchCache = [...BRANCH_CONFIGS];

export function registerBranchesFromServer(restaurants = []) {
  if (!Array.isArray(restaurants)) return;
  const normalized = restaurants
    .filter(Boolean)
    .map((r) => ({
      id: String(r.id ?? r.restaurant_id ?? ''),
      name: r.name || DEFAULT_HOTEL_NAME,
      branchName: r.branch_name || r.branchName || r.location || DEFAULT_BRANCH_NAME,
      address: r.address || DEFAULT_ADDRESS,
      phone: r.phone || r.contact_number || DEFAULT_PHONE,
      gstin: r.gstin || r.gst_number || DEFAULT_GSTIN,
      fssai: r.fssai || r.fssai_number || DEFAULT_FSSAI,
      acSurcharge: Number(r.ac_surcharge ?? DEFAULT_AC_SURCHARGE),
    }))
    .filter((b) => b.id);

  const map = new Map();
  for (const b of BRANCH_CONFIGS) {
    map.set(String(b.id), b);
  }
  for (const b of normalized) {
    const existing = map.get(String(b.id));
    map.set(String(b.id), existing ? { ...existing, ...b } : b);
  }
  runtimeBranchCache = Array.from(map.values());
}

/**
 * Resolves branch metadata by restaurant_id, restaurant object, or restaurant name.
 */
export function resolveBranchInfo(restaurantOrId, fallbackName) {
  if (restaurantOrId && typeof restaurantOrId === 'object') {
    const id = String(restaurantOrId.id ?? restaurantOrId.restaurant_id ?? '');
    const name = restaurantOrId.name || restaurantOrId.hotel_name || fallbackName;
    const found = findBranch(id, name);
    return {
      ...found,
      id: id || found.id,
      name: restaurantOrId.name || found.name,
      branchName: restaurantOrId.branchName || restaurantOrId.branch_name || found.branchName,
      address: restaurantOrId.address || found.address,
      phone: restaurantOrId.phone || found.phone,
      gstin: restaurantOrId.gstin || restaurantOrId.gst_number || found.gstin,
      fssai: restaurantOrId.fssai || restaurantOrId.fssai_number || found.fssai,
      acSurcharge: Number(restaurantOrId.ac_surcharge ?? found.acSurcharge ?? DEFAULT_AC_SURCHARGE),
    };
  }

  return findBranch(
    restaurantOrId != null ? String(restaurantOrId) : '',
    fallbackName
  );
}

function findBranch(id, name) {
  const idStr = String(id || '').trim();
  const nameLower = String(name || '').trim().toLowerCase();

  if (idStr) {
    const byId = runtimeBranchCache.find((b) => String(b.id) === idStr);
    if (byId) return byId;
  }

  if (nameLower) {
    const byName = runtimeBranchCache.find(
      (b) =>
        b.name.toLowerCase() === nameLower ||
        b.branchName.toLowerCase() === nameLower ||
        `${b.name} ${b.branchName}`.toLowerCase() === nameLower
    );
    if (byName) return byName;
  }

  return {
    ...BRANCH_CONFIGS[0],
    id: idStr || BRANCH_CONFIGS[0].id,
    name: name || BRANCH_CONFIGS[0].name,
  };
}

export function getAcSurchargeAmount(branchInfo) {
  const val = Number(branchInfo?.acSurcharge ?? DEFAULT_AC_SURCHARGE);
  return Number.isFinite(val) ? val : 10;
}
