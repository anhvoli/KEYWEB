import { copyFile, mkdir } from 'node:fs/promises'
import { join, resolve } from 'node:path'

const output = resolve(process.argv[2] ?? 'dist')
const entry = join(output, 'index.html')
const routes = ['trang-chu', 'admin', 'admin/goi', 'admin/khoa', 'admin/nhat-ky', 'admin/api-android', 'admin/api-android/dang-nhap', 'admin/anogs']

await Promise.all([
  copyFile(entry, join(output, '404.html')),
  ...routes.map(async (route) => {
    const directory = join(output, route)
    await mkdir(directory, { recursive: true })
    await copyFile(entry, join(directory, 'index.html'))
  }),
])
