// CloudFront Functions: 拡張子のないパス(画面の URL)は、SPA の入口を返す
// /api/* には付けないので、API の 404 は変わらない
function handler(event) {
    var request = event.request
    var last = request.uri.split("/").pop()
    if (last.indexOf(".") === -1) {
        request.uri = "/_shell.html"
    }
    return request
}
