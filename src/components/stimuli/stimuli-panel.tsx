"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError, api, toastError } from "@/lib/api-client";

export interface StimulusItem {
  id: string;
  caption: string;
  url: string | null;
}

const MAX = 6;
const MAX_BYTES = 5 * 1024 * 1024;

/** Upload and manage screenshots/mockups for a draft experiment. */
export function StimuliPanel({ experimentId, stimuli }: { experimentId: string | null; stimuli: StimulusItem[] }) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [caption, setCaption] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  async function upload() {
    if (!experimentId || !file) return;
    if (file.size > MAX_BYTES) {
      toast.error("Images must be 5 MB or smaller");
      return;
    }
    setBusy("upload");
    try {
      const form = new FormData();
      form.set("file", file);
      form.set("caption", caption);
      const res = await fetch(`/api/experiments/${experimentId}/stimuli`, { method: "POST", body: form });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new ApiError(data.error ?? `Upload failed (${res.status})`, res.status);
      toast.success("Screen added");
      setFile(null);
      setCaption("");
      if (fileRef.current) fileRef.current.value = "";
      router.refresh();
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(null);
    }
  }

  async function remove(id: string) {
    setBusy(id);
    try {
      await api(`/api/experiments/${experimentId}/stimuli/${id}`, { method: "DELETE" });
      toast.success("Screen removed");
      router.refresh();
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Screens and mockups</CardTitle>
        <CardDescription>
          Optional. Upload screenshots or designs of your product. Participants see them with every question and can refer
          to them as S1, S2… Reactions to static images are impressions, not observed usability behaviour.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!experimentId ? (
          <p className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">Save the draft first, then add screens.</p>
        ) : (
          <>
            {stimuli.length > 0 && (
              <ul className="grid gap-3 sm:grid-cols-2">
                {stimuli.map((s, i) => (
                  <li key={s.id} className="overflow-hidden rounded-lg border">
                    {s.url && (
                      // eslint-disable-next-line @next/next/no-img-element -- private signed URL
                      <img src={s.url} alt={s.caption} className="aspect-video w-full bg-muted object-contain object-top" />
                    )}
                    <div className="flex items-start gap-2 px-3 py-2">
                      <p className="min-w-0 flex-1 text-xs">
                        <span className="mr-1.5 font-mono font-semibold text-primary">S{i + 1}</span>
                        {s.caption}
                      </p>
                      <Button type="button" size="icon-sm" variant="ghost" aria-label={`Remove S${i + 1}`} disabled={busy !== null} onClick={() => remove(s.id)}>
                        {busy === s.id ? <Loader2 className="animate-spin" /> : <Trash2 className="text-destructive" />}
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {stimuli.length < MAX ? (
              <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                <div className="space-y-2">
                  <Label htmlFor="stimulus-file">Image (PNG, JPEG or WebP, max 5 MB)</Label>
                  <Input
                    ref={fileRef}
                    id="stimulus-file"
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="stimulus-caption">What does this screen show?</Label>
                  <Input id="stimulus-caption" maxLength={300} value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="e.g. Pricing page" />
                </div>
                <Button type="button" variant="outline" onClick={upload} disabled={!file || !caption.trim() || busy !== null}>
                  {busy === "upload" ? <Loader2 className="animate-spin" /> : <ImagePlus />} Add screen
                </Button>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">Maximum of {MAX} screens reached.</p>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
