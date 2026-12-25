declare module '*.vue' {
  import type { DefineComponent } from 'nativescript-vue'
  const component: DefineComponent<object, object, unknown>
  export default component
}
