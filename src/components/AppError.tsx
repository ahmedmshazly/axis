// The screen a person gets when a render throws (launch path, defect 2).
//
// What is proven: this screen's words and actions, by tests/app-error.test.mjs,
// and that main.tsx wraps the app in it (local mode) and cloud.tsx wraps the
// App render in it (cloud mode). What is NOT proven: that a real render
// crash reaches it end to end. Four harness-side ways to make a real render
// throw were tried and none reached a boundary (Array.map on the task list
// throws in the loader, Intl.DateTimeFormat.format is never called on the
// board, matchMedia and Array.sort fire but React does not treat them as render
// failures). The honest label is that the recovery screen is proven and the
// route into it is not.
//
// Without a boundary, a thrown render unmounts the whole tree: the page goes
// blank, and in local mode the recovery anyone reaches for (clearing site
// data) IS the workspace. So this screen says the work is still on the device,
// offers Try again (re-render the same tree) and Reload, and offers nothing
// that deletes anything.
import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';

type Props = { children: ReactNode };
type State = { failed: boolean };

export class AppError extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // For whoever is debugging. Never shown, because a raw message is not
    // something a person can act on.
    console.error('Axis could not draw this screen:', error, info.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="app-error" role="alert">
        <div className="app-error-card">
          <h1>Something went wrong on this screen</h1>
          <p>Your work is still on this device. Nothing was deleted, and nothing you saved was lost.</p>
          <p>Trying again draws the screen once more. Reloading starts the app fresh. Both keep your work.</p>
          <div className="button-row">
            <button className="button primary" type="button" onClick={() => this.setState({ failed: false })}>
              Try again
            </button>
            <button className="button" type="button" onClick={() => window.location.reload()}>
              Reload
            </button>
          </div>
        </div>
      </main>
    );
  }
}
