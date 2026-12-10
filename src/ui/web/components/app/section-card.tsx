import { cn } from "cn";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/ui/web/components/ui/card";

export function SectionCard({
  title,
  description,
  action,
  children,
  className,
  contentClassName,
  headingLevel = 2,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  contentClassName?: string;
  /** The title is a real heading so screen-reader users can jump between cards; use 3 under an h2 section. */
  headingLevel?: 2 | 3;
}) {
  const Heading = headingLevel === 3 ? "h3" : "h2";
  return (
    <Card className={className}>
      <CardHeader>
        {/* Preflight resets heading type, so the card title looks exactly as before. */}
        <CardTitle>
          <Heading>{title}</Heading>
        </CardTitle>
        {description ? <CardDescription className="[overflow-wrap:anywhere]">{description}</CardDescription> : null}
        {action ? <CardAction>{action}</CardAction> : null}
      </CardHeader>
      <CardContent className={cn(contentClassName)}>{children}</CardContent>
    </Card>
  );
}
