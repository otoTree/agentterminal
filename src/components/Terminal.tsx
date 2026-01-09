import { useEffect, useRef } from 'react';
import { Terminal as XTerm } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { WebglAddon } from '@xterm/addon-webgl';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { TerminalTheme } from '@/lib/themes';
import '@xterm/xterm/css/xterm.css';

interface TerminalProps {
  id: string;
  type: 'local' | 'ssh';
  connection?: {
    host: string;
    port: number;
    username: string;
    password?: string;
    key_path?: string;
  };
  visible: boolean;
  theme: TerminalTheme;
}

interface PtyPayload {
  id: string;
  data: string;
}

export function Terminal({ id, type, connection, visible, theme }: TerminalProps) {
  const terminalRef = useRef<HTMLDivElement>(null);
  const xtermRef = useRef<XTerm | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);
  const initialized = useRef(false);

  useEffect(() => {
    if (xtermRef.current) {
      xtermRef.current.options.theme = {
        background: theme.background,
        foreground: theme.foreground,
        cursor: theme.cursor,
        selectionBackground: theme.selectionBackground,
        black: theme.black,
        red: theme.red,
        green: theme.green,
        yellow: theme.yellow,
        blue: theme.blue,
        magenta: theme.magenta,
        cyan: theme.cyan,
        white: theme.white,
        brightBlack: theme.brightBlack,
        brightRed: theme.brightRed,
        brightGreen: theme.brightGreen,
        brightYellow: theme.brightYellow,
        brightBlue: theme.brightBlue,
        brightMagenta: theme.brightMagenta,
        brightCyan: theme.brightCyan,
        brightWhite: theme.brightWhite,
      };
    }
  }, [theme]);

  useEffect(() => {
    if (visible && xtermRef.current && fitAddonRef.current) {
      setTimeout(() => {
        fitAddonRef.current?.fit();
        const dims = fitAddonRef.current?.proposeDimensions();
        if (dims) {
          invoke('resize_pty', { id, rows: dims.rows, cols: dims.cols }).catch(console.error);
        }
        xtermRef.current?.focus();
      }, 50);
    }
  }, [visible, id]);

  useEffect(() => {
    if (!terminalRef.current || initialized.current) return;
    console.log(`Initializing terminal ${id} of type ${type}`);
    initialized.current = true;

    // Initialize xterm.js
    const term = new XTerm({
      cursorBlink: true,
      fontSize: 14,
      fontFamily: 'Menlo, Monaco, "Courier New", monospace',
      theme: {
        background: theme.background,
        foreground: theme.foreground,
        cursor: theme.cursor,
        selectionBackground: theme.selectionBackground,
        black: theme.black,
        red: theme.red,
        green: theme.green,
        yellow: theme.yellow,
        blue: theme.blue,
        magenta: theme.magenta,
        cyan: theme.cyan,
        white: theme.white,
        brightBlack: theme.brightBlack,
        brightRed: theme.brightRed,
        brightGreen: theme.brightGreen,
        brightYellow: theme.brightYellow,
        brightBlue: theme.brightBlue,
        brightMagenta: theme.brightMagenta,
        brightCyan: theme.brightCyan,
        brightWhite: theme.brightWhite,
      },
      allowProposedApi: true,
    });

    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);
    fitAddonRef.current = fitAddon;
    
    // Optional: WebGL addon for performance
    try {
      const webglAddon = new WebglAddon();
      term.loadAddon(webglAddon);
    } catch (e) {
      console.warn('WebGL addon could not be loaded', e);
    }

    term.open(terminalRef.current);
    xtermRef.current = term;
    term.write('\x1b[32mTerminal initialized...\x1b[0m\r\n');
    
    // Delay fit to ensure the container has dimensions
    setTimeout(() => {
      fitAddon.fit();
      const { rows, cols } = fitAddon.proposeDimensions() || { rows: 24, cols: 80 };
      
      if (type === 'local') {
        console.log(`Spawning local PTY for ${id}`);
        invoke('spawn_pty', { id, rows, cols }).catch(err => {
          console.error(`Failed to spawn PTY: ${err}`);
          term.write(`\r\n\x1b[31mError spawning PTY: ${err}\x1b[0m\r\n`);
        });
      } else if (type === 'ssh' && connection) {
        console.log(`Connecting SSH for ${id} to ${connection.host}`);
        term.write(`Connecting to ${connection.username}@${connection.host}...\r\n`);
        invoke('connect_ssh', { 
          id, 
          host: connection.host, 
          port: connection.port, 
          username: connection.username, 
          password: connection.password,
          key_path: connection.key_path,
          rows, 
          cols 
        }).catch(err => {
          term.write(`\r\n\x1b[31mError connecting: ${err}\x1b[0m\r\n`);
        });
      }
    }, 100);

    // Handle user input
    term.onData((data) => {
      invoke('write_pty', { id, data }).catch(console.error);
    });

    // Listen for data from backend
    const unlisten = listen<PtyPayload>('pty-data', (event) => {
      if (event.payload.id === id) {
        console.log(`Received ${event.payload.data.length} bytes for ${id}`);
        term.write(event.payload.data);
      } else {
        // console.log(`Received data for different terminal: ${event.payload.id}, current: ${id}`);
      }
    });

    // Handle resize using ResizeObserver for more reliable layout updates
    const resizeObserver = new ResizeObserver(() => {
      if (visible) {
        fitAddon.fit();
        const dims = fitAddon.proposeDimensions();
        if (dims) {
          invoke('resize_pty', { id, rows: dims.rows, cols: dims.cols }).catch(console.error);
        }
      }
    });

    if (terminalRef.current) {
      resizeObserver.observe(terminalRef.current);
    }

    return () => {
      console.log(`Disposing terminal ${id}`);
      resizeObserver.disconnect();
      unlisten.then((fn) => fn());
      term.dispose();
      initialized.current = false;
    };
  }, [id, type, connection]);

  return (
    <div 
      ref={terminalRef} 
      className={`absolute inset-0 p-2 ${visible ? 'block' : 'hidden'}`}
    />
  );
}
