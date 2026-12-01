/**
 * Địa giới 3 cấp (Tỉnh → Huyện → Xã) — dữ liệu cũ dùng cho đơn 3 cấp.
 * File ~1.5MB nên tải động (chỉ tải khi người dùng chọn địa chỉ 3 cấp).
 */
let cache = null

export async function loadVnLocations() {
  if (!cache) {
    cache = import('./vn_locations.json').then((module) => module.default || module)
  }
  return cache
}

export function getProvinces3(locations) {
  return (locations || []).map((province) => province.name).filter(Boolean)
}

export function getDistricts3(locations, provinceName) {
  const province = (locations || []).find((item) => item.name === provinceName)
  return (province?.districts || []).map((district) => district.name).filter(Boolean)
}

export function getWards3(locations, provinceName, districtName) {
  const province = (locations || []).find((item) => item.name === provinceName)
  const district = (province?.districts || []).find((item) => item.name === districtName)
  return (district?.wards || []).map((ward) => ward.name).filter(Boolean)
}
