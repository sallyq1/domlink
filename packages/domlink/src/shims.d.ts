declare module 'launch-editor' {
  function launchEditor(
    file: string,
    specifiedEditor?: string | null,
    onErrorCallback?: (fileName: string, errorMessage: string | null) => void,
  ): void
  export default launchEditor
}
