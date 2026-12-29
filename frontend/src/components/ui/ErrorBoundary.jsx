import React from "react";
import { AlertCircle, RefreshCw } from "lucide-react";
import { Button } from "./Button.jsx";

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error("ErrorBoundary caught an error:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-canvas p-6">
          <div className="max-w-md w-full ab-card border-border p-8 text-center shadow-card">
            <div className="inline-flex p-3 rounded-full ab-status-danger mb-4">
              <AlertCircle className="w-8 h-8" />
            </div>
            <h2 className="text-xl font-bold text-ink-text mb-2">
              Something went wrong
            </h2>
            <p className="text-sm text-ink-secondary mb-6">
              {this.state.error?.message ||
                "An unexpected application error occurred."}
            </p>
            <Button
              variant="primary"
              onClick={() => window.location.reload()}
              className="w-full gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              Reload Page
            </Button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
