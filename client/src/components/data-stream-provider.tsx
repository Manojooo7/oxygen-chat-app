// Oxygen (ISS-11): NOT USED. Kept for possible future use; nothing mounts or
// imports this.
//
// Why it exists: inherited from the template, which most likely took it from
// Vercel's open-source chatbot, where it fed the "artifacts" side panel. The
// template has no artifacts: chat.tsx only pushed every data-* part into it
// (error, usage, traceId, title) and nothing ever read `dataStream`. Yet every
// message called useDataStream(), so each data part re-rendered the whole list
// and got past the message memo.
//
// Reuse it only for a feature that needs data parts outside their message (e.g.
// a progress panel fed by agent progress events). Then mount the provider in
// App.tsx, write to it from chat.tsx's onData, and read it only in that
// feature's component: never in message.tsx / messages.tsx.
import React, { createContext, useContext, useMemo, useState } from 'react';
import type { DataUIPart } from 'ai';
import type { CustomUIDataTypes } from '@chat-template/core';

interface DataStreamContextValue {
  dataStream: DataUIPart<CustomUIDataTypes>[];
  setDataStream: React.Dispatch<
    React.SetStateAction<DataUIPart<CustomUIDataTypes>[]>
  >;
}

const DataStreamContext = createContext<DataStreamContextValue | null>(null);

export function DataStreamProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [dataStream, setDataStream] = useState<DataUIPart<CustomUIDataTypes>[]>(
    [],
  );

  const value = useMemo(() => ({ dataStream, setDataStream }), [dataStream]);

  return (
    <DataStreamContext.Provider value={value}>
      {children}
    </DataStreamContext.Provider>
  );
}

export function useDataStream() {
  const context = useContext(DataStreamContext);
  if (!context) {
    throw new Error('useDataStream must be used within a DataStreamProvider');
  }
  return context;
}
