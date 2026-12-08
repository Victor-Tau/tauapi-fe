import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Markdown from "react-markdown";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  markNoticeSeen,
  readSeenNotice,
  shouldShowNotice,
} from "@/domain/notice";
import { useLoginProgressRun } from "@/lib/login-progress";
import { siteQueries } from "@/queries/site";

/**
 * The global notice (`GET /api/notice`, Markdown). It opens once per notice
 * text: dismissing it is remembered until an admin changes the content.
 * A failed or empty notice stays silent — it must never block the console.
 */
export function NoticeDialog() {
  const notice = useQuery(siteQueries.notice()).data ?? "";
  const [seen, setSeen] = useState(readSeenNotice);
  // The text being shown is kept while closing, so the exit animation does not
  // flash an empty dialog once `seen` catches up.
  const [dismissed, setDismissed] = useState<string | null>(null);

  // Right after a sign-in the progress screen covers the console; the notice
  // waits for it to lift instead of opening unseen underneath.
  const entering = useLoginProgressRun() !== 0;

  const open =
    !entering && shouldShowNotice(notice, seen) && dismissed !== notice;

  function dismiss() {
    setDismissed(notice);
    markNoticeSeen(notice);
    setSeen(readSeenNotice());
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && dismiss()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>公告</DialogTitle>
        </DialogHeader>
        <div className="max-h-[60svh] overflow-y-auto pr-1 text-sm leading-relaxed break-words [&_a]:text-primary [&_a]:underline [&_blockquote]:border-l-2 [&_blockquote]:pl-3 [&_blockquote]:text-muted-foreground [&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_h1]:text-base [&_h1]:font-semibold [&_h2]:font-semibold [&_h3]:font-semibold [&_img]:max-w-full [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:my-2 [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-muted [&_pre]:p-3 [&_ul]:list-disc [&_ul]:pl-5">
          <Markdown
            // Raw HTML is not rendered (react-markdown default); links open
            // in a new tab without leaking the opener.
            components={{
              a: ({ href, children }) => (
                <a href={href} target="_blank" rel="noopener noreferrer">
                  {children}
                </a>
              ),
            }}
          >
            {notice}
          </Markdown>
        </div>
        <DialogFooter>
          <Button size="sm" onClick={dismiss}>
            我知道了
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
