import { authenticateAndroid } from '../server/androidAuth.ts'

export default {
  fetch(request: Request) {
    return authenticateAndroid(request, process.env)
  },
}
