'use client'

import { useEffect, useState, useCallback, useRef } from 'react'
import { supabase } from '@/lib/supabaseClient'
import { Card, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Input } from '@/components/ui/input'
import { RefreshCcw, User, Bell, BellOff } from 'lucide-react'
import ReactMarkdown from 'react-markdown'

export default function ChatViewer() {
  const [sessions, setSessions] = useState<any[]>([])
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedSession, setSelectedSession] = useState<string | null>(null)
  const [messages, setMessages] = useState<any[]>([])
  const [loading, setLoading] = useState(false)
  const [soundEnabled, setSoundEnabled] = useState(true)
  const scrollRef = useRef<HTMLDivElement>(null)
  const lastMessageCount = useRef(0)

  const playNotification = () => {
    if (soundEnabled) {
      const audio = new Audio('https://assets.mixkit.co/active_storage/sfx/2354/2354-preview.mp3')
      audio.volume = 0.2
      audio.play().catch(() => {})
    }
  }

  const fetchSessions = useCallback(async () => {
    setLoading(true)
    const { data } = await supabase
      .from('n8n_chat_histories')
      .select('session_id, customer_email, customer_firstname, customer_id')
      .order('id', { ascending: false })

    if (data) {
      const uniqueSessions = Array.from(
        new Map(data.map(item => [item.session_id, item])).values()
      )
      setSessions(uniqueSessions)
    }
    setLoading(false)
  }, [])

  const fetchMessages = useCallback(async () => {
    if (!selectedSession) return
    const { data } = await supabase
      .from('n8n_chat_histories')
      .select('*')
      .eq('session_id', selectedSession)
      .order('id', { ascending: true })
    
    if (data) {
      const cleanMessages = data.map((row: any) => {
        let raw = row.message;
        const rawStr = typeof raw === 'object' ? JSON.stringify(raw) : String(raw);

        let finalType: 'human' | 'ai' = 'human'; 
        if (rawStr.includes('"type":"ai"') || rawStr.includes('"type": "ai"')) {
          finalType = 'ai';
        } else if (rawStr.includes('"type":"human"') || rawStr.includes('"type": "human"')) {
          finalType = 'human';
        } else {
          finalType = row.customer_email ? 'human' : 'ai';
        }

        let finalContent = "";
        const contentRegex = /"content"\s*:\s*"(.*)"\s*}/s;
        const match = rawStr.match(contentRegex);

        if (match && match[1]) {
          finalContent = match[1].replace(/\\n/g, '\n').replace(/\\"/g, '"');
        } else {
          finalContent = rawStr
            .replace(/^[^{]*{\s*"type":\s*"(ai|human)"\s*,\s*"content":\s*"/, "")
            .replace(/"\s*}\s*$/, "")
            .replace(/\\n/g, '\n')
            .replace(/\\/g, '');
        }

        return { id: row.id, type: finalType, content: finalContent.trim() };
      }).filter(m => m.content && !m.content.includes('[Used tools:'));

      if (cleanMessages.length > lastMessageCount.current && lastMessageCount.current !== 0) {
        playNotification()
      }
      lastMessageCount.current = cleanMessages.length
      setMessages(cleanMessages)
    }
  }, [selectedSession, soundEnabled])

  useEffect(() => {
    const timer = setTimeout(() => {
      if (scrollRef.current) {
        const viewport = scrollRef.current.querySelector('[data-radix-scroll-area-viewport]');
        if (viewport) viewport.scrollTo({ top: viewport.scrollHeight, behavior: 'smooth' });
      }
    }, 150);
    return () => clearTimeout(timer);
  }, [messages]);

  useEffect(() => { fetchSessions() }, [fetchSessions])
  useEffect(() => { fetchMessages() }, [fetchMessages])

  const selectedSessionData = sessions.find(s => s.session_id === selectedSession);

  return (
    <div className="fixed inset-0 flex bg-black text-zinc-100 p-4 gap-4 overflow-hidden font-sans">
      
      {/* SIDEBAR */}
      <aside className="w-80 flex flex-col h-full gap-4 shrink-0">
        <Card className="bg-zinc-900 border-zinc-800 flex-1 overflow-hidden flex flex-col shadow-xl">
          <CardHeader className="p-4 space-y-4 shrink-0">
            <div className="flex items-center justify-between">
              <CardTitle className="text-lg font-bold flex items-center gap-2 text-white">
                <User className="h-5 w-5 text-blue-400" /> Clients
              </CardTitle>
              <div className="flex gap-1">
                <Button variant="ghost" size="icon" onClick={() => setSoundEnabled(!soundEnabled)} className="h-8 w-8">
                  {soundEnabled ? <Bell className="h-4 w-4 text-blue-400" /> : <BellOff className="h-4 w-4 text-zinc-600" />}
                </Button>
                <Button variant="ghost" size="icon" onClick={() => { fetchSessions(); if(selectedSession) fetchMessages(); }} className="h-8 w-8 text-zinc-400">
                  <RefreshCcw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
                </Button>
              </div>
            </div>
            <Input 
              placeholder="Rechercher..." 
              className="bg-black border-zinc-800 text-xs text-white"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </CardHeader>
          <ScrollArea className="flex-1 border-t border-zinc-800">
            <div className="p-2 space-y-1">
              {sessions.filter(s => (s.customer_firstname || '').toLowerCase().includes(searchQuery.toLowerCase())).map(session => (
                <Button 
                  key={session.session_id} 
                  variant={selectedSession === session.session_id ? "secondary" : "ghost"} 
                  className={`w-full justify-start h-20 px-3 flex flex-col items-start gap-1 py-3 transition-all ${
                    selectedSession === session.session_id ? 'bg-zinc-800 border-zinc-700' : 'hover:bg-zinc-800/40'
                  }`} 
                  onClick={() => { lastMessageCount.current = 0; setSelectedSession(session.session_id); }}
                >
                  <div className="flex items-center w-full">
                    <div className={`w-2 h-2 rounded-full mr-3 shrink-0 ${selectedSession === session.session_id ? 'bg-blue-400 shadow-[0_0_8px_#3b82f6]' : 'bg-zinc-600'}`} />
                    <span className="text-[12px] truncate text-white flex items-center gap-1">
                      <span className="font-bold">{session.customer_firstname || "Client"}</span> 
                      <span className="font-normal text-zinc-400">({session.customer_id || "ID"})</span>
                    </span>
                  </div>
                  <span className="ml-5 text-[10px] text-zinc-500 truncate text-left italic w-full">
                    {session.customer_email || "Aucun email"}
                  </span>
                </Button>
              ))}
            </div>
          </ScrollArea>
        </Card>
      </aside>

      {/* CHAT MAIN AREA */}
      <main className="flex-1 h-full flex flex-col">
        <Card className="flex-1 bg-zinc-900 border-zinc-800 overflow-hidden flex flex-col shadow-2xl relative rounded-xl">
          <div className="p-4 border-b border-zinc-800 bg-zinc-900/50 backdrop-blur-md shrink-0">
            <h2 className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest">CONVERSATION ACTIVE</h2>
            <div className="text-sm text-blue-400 flex items-center gap-1">
              {selectedSessionData ? (
                <>
                  <span className="font-bold text-blue-400">{selectedSessionData.customer_firstname}</span> 
                  <span className="font-normal text-zinc-500">({selectedSessionData.customer_id})</span>
                </>
              ) : "Sélectionnez un client"}
            </div>
          </div>
          
          <ScrollArea ref={scrollRef} className="flex-1 overflow-y-auto bg-zinc-950/20">
            <div className="max-w-3xl mx-auto p-8 flex flex-col gap-10">
              {messages.map((m) => (
                <div key={m.id} className={`flex w-full animate-in fade-in slide-in-from-bottom-2 duration-300 ${m.type === 'human' ? 'justify-end' : 'justify-start'}`}>
                  <div className={`relative p-6 rounded-2xl border shadow-xl max-w-[90%]
                    ${m.type === 'human' 
                      ? 'bg-blue-600 border-blue-500 text-white rounded-tr-none' 
                      : 'bg-zinc-800 border-zinc-700 text-zinc-100 rounded-tl-none'
                    }`}>
                    <span className="text-[9px] uppercase font-black mb-3 block opacity-50 tracking-widest">
                      {m.type === 'human' ? 'CLIENT' : 'AGENT IA'}
                    </span>
                    <div className="text-[15px] leading-relaxed prose prose-invert prose-strong:text-blue-300 max-w-none">
                      <ReactMarkdown>{m.content}</ReactMarkdown>
                    </div>
                  </div>
                </div>
              ))}
              <div className="h-10 w-full shrink-0" />
            </div>
          </ScrollArea>
        </Card>
      </main>
    </div>
  )
}