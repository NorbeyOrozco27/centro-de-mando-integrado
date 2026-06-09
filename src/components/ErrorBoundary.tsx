import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw, Home } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: string | null;
}

class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
    errorInfo: null
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error, errorInfo: null };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error:', error, errorInfo);
    
    let detailedInfo = '';
    try {
      // Check if it's a Firestore JSON error
      const parsed = JSON.parse(error.message);
      if (parsed.error) {
        detailedInfo = `Error de Base de Datos: ${parsed.error} (${parsed.operationType} en ${parsed.path})`;
      }
    } catch (e) {
      detailedInfo = error.message;
    }

    this.setState({
      errorInfo: detailedInfo
    });
  }

  private handleReset = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
    window.location.href = '/';
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0a0f1e] flex items-center justify-center p-6">
          <div className="max-w-2xl w-full bg-slate-900 border-2 border-slate-800 rounded-[3rem] p-12 text-center shadow-[0_0_100px_rgba(0,0,0,0.5)] animate-in zoom-in duration-500">
            <div className="w-24 h-24 bg-rose-500/10 rounded-[2rem] flex items-center justify-center mx-auto mb-8 border-2 border-rose-500/20">
              <AlertTriangle className="w-12 h-12 text-rose-500" />
            </div>
            
            <h1 className="text-4xl font-black text-white tracking-tighter mb-4 uppercase">Algo salió mal</h1>
            <p className="text-slate-400 text-lg font-medium mb-8">
              La aplicación ha encontrado un error inesperado. Hemos registrado el problema.
            </p>

            {this.state.errorInfo && (
              <div className="bg-black/40 border border-slate-800 rounded-2xl p-6 mb-10 text-left overflow-x-auto">
                <p className="text-rose-400 font-mono text-sm break-words">
                  {this.state.errorInfo}
                </p>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <button
                onClick={() => window.location.reload()}
                className="flex items-center justify-center gap-3 bg-blue-600 hover:bg-blue-500 text-white px-8 py-4 rounded-2xl font-black uppercase tracking-widest transition-all shadow-lg shadow-blue-900/40 active:scale-95"
              >
                <RefreshCw className="w-5 h-5" />
                Reintentar
              </button>
              
              <button
                onClick={this.handleReset}
                className="flex items-center justify-center gap-3 bg-slate-800 hover:bg-slate-700 text-white px-8 py-4 rounded-2xl font-black uppercase tracking-widest transition-all active:scale-95"
              >
                <Home className="w-5 h-5" />
                Ir al Inicio
              </button>
            </div>
            
            <p className="mt-12 text-slate-600 text-xs font-bold uppercase tracking-[0.3em]">
              Soporte Técnico • Gestión de Flota
            </p>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
