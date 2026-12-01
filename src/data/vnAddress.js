import addressData from './vn-address.json'

/**
 * Địa giới 2 cấp (34 tỉnh/thành + xã/phường), cùng dữ liệu với ERP web.
 * Định dạng rút gọn: [id, tên tỉnh, [tên xã/phường, ...]]
 */
const WARD_MAP = new Map()
for (const [, name, wards] of addressData) WARD_MAP.set(name, wards)

export const PROVINCES = addressData.map(([, name]) => name)

export function getWards(province) {
  return WARD_MAP.get(province) || []
}
