// Vite serves a `?url` import as the file's URL in the build.
declare module '*?url' {
  const url: string
  export default url
}
