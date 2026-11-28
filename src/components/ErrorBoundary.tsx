import { Component, type ErrorInfo, type ReactNode } from "react";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let message = error.message || "Unexpected application error.";
    try {
      const parsed = JSON.parse(error.message) as { error?: string; operationType?: string };
      if (parsed.error) {
        message = `Database operation (${parsed.operationType ?? "sync"}) failed: ${parsed.error}`;
      }
    } catch {
      // plain error message
    }
    return { hasError: true, message };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("Pelagia ErrorBoundary caught:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[100dvh] w-full bg-[#040B14] text-slate-100 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#061322] border border-rose-400/40 rounded-xl p-6 text-center space-y-4">
            <h1 className="font-display text-xl text-rose-300">Submersible Comms Interrupted</h1>
            <p className="text-sm text-slate-300 leading-relaxed">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 min-h-[42px] rounded-lg bg-cyan-400 hover:bg-cyan-300 text-[#04101E] font-display text-sm cursor-pointer"
            >
              Resurface &amp; Reload
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
