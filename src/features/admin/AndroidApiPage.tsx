import { Terminal } from 'lucide-react'
import styles from './AndroidApiPage.module.css'
import workspace from './AdminWorkspace.module.css'

const curlExample = [
  'curl -sS -X POST "https://<ten-mien-vercel>/api/auth" \\',
  '  -H "Content-Type: application/x-www-form-urlencoded" \\',
  '  --data-urlencode "uname=KEY_CUA_BAN" \\',
  '  --data-urlencode "cs=UUID_V3_CUA_THIET_BI"',
].join('\n')

const success = JSON.stringify({ status: 'abc', Lib: '<Base64 của file .so arm64-v8a>', Dias: '30 Days', check: '1' }, null, 2)
const failure = JSON.stringify({ status: 'fail', reason: 'Key đã hết hạn.' }, null, 2)

export function AndroidApiPage() {
  return (
    <div className={workspace.stack}>
      <div className={workspace.pageHeading}>
        <div><h1>API Android</h1><p>Xác thực khóa giấy phép theo thiết bị và cấp thư viện cho Android client.</p></div>
      </div>

      <section className={workspace.panel} aria-labelledby="android-endpoint">
        <div className={workspace.panelHeader}><h2 id="android-endpoint"><Terminal size={18} aria-hidden="true" /> Endpoint xác thực</h2></div>
        <div className={styles.endpoint}><strong>POST</strong><code>/api/auth</code></div>
        <p className={styles.description}>Gửi dữ liệu dạng <code>application/x-www-form-urlencoded</code> đến tên miền Vercel của ShopWeb.</p>
        <dl className={styles.fields}>
          <div><dt><code>uname</code></dt><dd>Chuỗi key mà người dùng nhập.</dd></div>
          <div><dt><code>cs</code></dt><dd>UUID v3 do Android client tạo từ key và thông tin thiết bị.</dd></div>
        </dl>
        <pre className={styles.code}><code>{curlExample}</code></pre>
      </section>

      <div className={styles.responses}>
        <section className={workspace.panel} aria-labelledby="android-success">
          <div className={workspace.panelHeader}><h2 id="android-success">Hợp lệ · HTTP 200</h2></div>
          <pre className={styles.code}><code>{success}</code></pre>
        </section>
        <section className={workspace.panel} aria-labelledby="android-failure">
          <div className={workspace.panelHeader}><h2 id="android-failure">Bị từ chối · HTTP 200</h2></div>
          <pre className={styles.code}><code>{failure}</code></pre>
        </section>
      </div>

      <section className={workspace.panel} aria-labelledby="android-config">
        <div className={workspace.panelHeader}><h2 id="android-config">Cấu hình máy chủ</h2></div>
        <dl className={styles.fields}>
          <div><dt><code>ANDROID_AUTH_LICENSES_JSON</code></dt><dd>Danh sách bản ghi với <code>keySha256</code>, <code>cs</code> đã liên kết và <code>expiresAt</code> theo UTC.</dd></div>
          <div><dt><code>ANDROID_AUTH_LIB_URL</code></dt><dd>URL HTTPS tải thư viện <code>.so</code> arm64-v8a, tối đa 3 MiB.</dd></div>
          <div><dt><code>ANDROID_AUTH_LIB_SHA256</code></dt><dd>Mã SHA-256 của tệp thư viện gốc.</dd></div>
          <div><dt><code>ANDROID_AUTH_LIB_TOKEN</code></dt><dd>Token tùy chọn để đọc thư viện từ kho tệp riêng.</dd></div>
        </dl>
      </section>
    </div>
  )
}
