import { sampleProfile } from '../../data/sampleProfile'

function quote(value: string) {
  return `"${value.replaceAll('"', '""')}"`
}

export function exportProfileCsv() {
  const rows = [
    ['Mã hồ sơ', 'Nhóm dữ liệu', 'Trường', 'Giá trị'],
    ...sampleProfile.groups.flatMap(({ label, fields }) =>
      fields.map((field) => [sampleProfile.id, label, field.label, field.value]),
    ),
  ]
  const csv = rows.map((row) => row.map(quote).join(',')).join('\r\n')
  const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'shopweb-ho-so-mau.csv'
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
