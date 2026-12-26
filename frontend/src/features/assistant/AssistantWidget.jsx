import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { ArrowRight, Send, Sparkles, X } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router';
import { assistantChatInputSchema, formatCurrency, formatDateTime } from '@cinema/shared';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { apiFetch } from '@/lib/api';

const QUICK_PROMPTS = [
  'Tối nay ở Quận 1 có phim IMAX nào không?',
  'Gợi ý phim tình cảm hoặc gia đình sắp chiếu',
  'Suất chiếu nào có giá vé mềm nhất?',
];

export default function AssistantWidget() {
  const [open, setOpen] = useState(false);
  const [history, setHistory] = useState([]);

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    setError,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(assistantChatInputSchema),
    defaultValues: { message: '' },
  });

  const chatMutation = useMutation({
    mutationFn: (payload) =>
      apiFetch('/api/v1/assistant/chat', {
        method: 'POST',
        body: payload,
        skipAuthRefresh: true,
      }),
    onSuccess: (res, variables) => {
      const data = res?.data;
      setHistory((prev) => [
        ...prev,
        {
          id: `${Date.now()}-${prev.length}`,
          question: variables.message,
          reply: data?.reply || 'Không có phản hồi.',
          suggestions: Array.isArray(data?.suggestions) ? data.suggestions : [],
        },
      ]);
      reset();
    },
    onError: (err) => {
      setError('root.server', {
        message: err?.detail || err?.message || 'Không thể kết nối trợ lý AI lúc này.',
      });
    },
  });

  useEffect(() => {
    if (!open) return undefined;
    function onKeyDown(e) {
      if (e.key === 'Escape') setOpen(false);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  function submitMessage(values) {
    chatMutation.mutate(values);
  }

  function handleQuickPrompt(text) {
    setValue('message', text, { shouldValidate: true });
    chatMutation.mutate({ message: text });
  }

  return (
    <div className="fixed right-4 bottom-20 z-40 md:bottom-6">
      {!open ? (
        <Button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Mở Trợ lý AI"
          className="h-12 gap-2 border-2 border-white bg-[#E11D48] px-5 text-white shadow-[4px_4px_0_0_#0D0D0D] transition-transform hover:-translate-y-0.5 hover:bg-[#BE123C]"
        >
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          <span className="font-bold tracking-wide">Trợ lý AI</span>
        </Button>
      ) : (
        <section
          role="dialog"
          aria-label="Trợ lý gợi ý suất chiếu AI"
          className="flex max-h-[75vh] w-[calc(100vw-2rem)] max-w-sm flex-col border-2 border-foreground bg-card text-card-foreground ring-2 ring-white shadow-[6px_6px_0_0_#E11D48]"
        >
          <header className="flex items-center justify-between border-b border-border bg-foreground px-4 py-3 text-background">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#E11D48]" aria-hidden="true" />
              <div>
                <h2 className="text-sm font-bold uppercase tracking-wide">Trợ lý Cinema AI</h2>
                <p className="text-[11px] text-neutral-300">Gợi ý phim & suất chiếu trực tiếp</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Đóng trợ lý AI"
              className="inline-flex h-9 w-9 items-center justify-center text-neutral-300 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </header>

          <div className="flex-1 space-y-4 overflow-y-auto p-4 text-sm">
            {history.length === 0 && !chatMutation.isPending && (
              <div className="space-y-3">
                <p className="text-muted-foreground">
                  Hỏi mình về phim đang chiếu, rạp, định dạng (2D/3D/IMAX) hoặc khung giờ bạn muốn
                  xem.
                </p>
                <div className="flex flex-wrap gap-2">
                  {QUICK_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => handleQuickPrompt(prompt)}
                      className="min-h-11 border border-border bg-muted/50 px-3 py-1.5 text-left text-xs font-medium text-foreground transition-colors hover:border-foreground hover:bg-muted"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {history.map((item) => (
              <div
                key={item.id}
                className="space-y-2.5 border-b border-border pb-3 last:border-b-0"
              >
                <div className="ml-6 border border-foreground bg-foreground px-3 py-2 text-xs text-background">
                  {item.question}
                </div>
                <div className="space-y-2 bg-muted/40 p-3">
                  <p className="leading-relaxed text-foreground">{item.reply}</p>
                  {item.suggestions.length > 0 && (
                    <ul className="space-y-2 pt-1">
                      {item.suggestions.map((s) => (
                        <li key={s.id} className="border border-border bg-card p-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-xs font-bold text-foreground">{s.movieTitle}</p>
                            <Badge variant="secondary" className="shrink-0 uppercase">
                              {s.format}
                            </Badge>
                          </div>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {s.cinemaName} · {s.screenName}
                          </p>
                          <div className="mt-2 flex items-center justify-between gap-2">
                            <span className="text-xs font-medium text-foreground">
                              {formatDateTime(s.startsAt)}
                              {s.minPrice !== null ? ` · Từ ${formatCurrency(s.minPrice)}` : ''}
                            </span>
                            <Link
                              to={`/showtimes/${s.id}/seats`}
                              onClick={() => setOpen(false)}
                              className="inline-flex min-h-9 items-center gap-1 bg-[#E11D48] px-3 py-1 text-xs font-bold text-white hover:bg-[#BE123C]"
                            >
                              Chọn ghế
                              <ArrowRight className="h-3 w-3" aria-hidden="true" />
                            </Link>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            ))}

            {chatMutation.isPending && (
              <div className="space-y-2" aria-busy="true">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-14 w-full" />
              </div>
            )}

            {errors.root?.server && (
              <Alert variant="destructive" role="alert">
                <AlertDescription>{errors.root.server.message}</AlertDescription>
              </Alert>
            )}
          </div>

          <form
            noValidate
            onSubmit={handleSubmit(submitMessage)}
            className="border-t border-border bg-card p-3"
          >
            <label htmlFor="assistant-message" className="sr-only">
              Câu hỏi cho trợ lý AI
            </label>
            <div className="flex items-center gap-2">
              <Input
                id="assistant-message"
                placeholder="Nhập câu hỏi về phim, suất chiếu..."
                aria-invalid={Boolean(errors.message)}
                aria-describedby={errors.message ? 'assistant-message-error' : undefined}
                disabled={chatMutation.isPending}
                {...register('message')}
              />
              <Button
                type="submit"
                size="icon"
                aria-label="Gửi câu hỏi"
                disabled={chatMutation.isPending}
                className="h-11 w-11 shrink-0"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
            {errors.message && (
              <p
                id="assistant-message-error"
                role="alert"
                className="mt-1.5 text-xs text-destructive"
              >
                {errors.message.message}
              </p>
            )}
          </form>
        </section>
      )}
    </div>
  );
}
