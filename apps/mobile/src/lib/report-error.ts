/**
 * Tells the app's own error handler of a problem that does not stop the app: a message on screen in
 * development, the phone's log in a release. A crash reporter that hooks the handler gets it too.
 */
export const reportError = (error: unknown) => {
  ErrorUtils.getGlobalHandler()(error, false);
};
