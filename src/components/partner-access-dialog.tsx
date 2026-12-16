import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Eye, KeyRound, ShieldOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  setAffiliatePartnerAccess, revokeAffiliatePartnerAccess, type AffiliatePartnerRow,
} from "@/lib/affiliates.functions";
import { impersonateUser } from "@/lib/admin.functions";
import { switchToImpersonatedSession } from "@/lib/impersonation";

/** Dostęp partnera do panelu partnera: login (e-mail) i hasło nadawane przez administratora. */
export function PartnerAccessDialog({
  partner, open, onOpenChange,
}: {
  partner: AffiliatePartnerRow;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const qc = useQueryClient();
  const setFn = useServerFn(setAffiliatePartnerAccess);
  const revokeFn = useServerFn(revokeAffiliatePartnerAccess);
  const impersonateFn = useServerFn(impersonateUser);
  const hasAccess = !!partner.user_id;
  const [email, setEmail] = useState(partner.portal_email ?? partner.email ?? "");
  const [password, setPassword] = useState("");

  const done = (msg: string) => {
    qc.invalidateQueries({ queryKey: ["affiliate-partners"] });
    toast.success(msg);
    onOpenChange(false);
  };
  const save = useMutation({
    mutationFn: () =>
      setFn({ data: { partner_id: partner.id, email, password: password || null } }),
    onSuccess: () => done(hasAccess ? "Zaktualizowano dostęp partnera" : "Utworzono dostęp do panelu partnera"),
    onError: (e: Error) => toast.error(e.message),
  });
  const revoke = useMutation({
    mutationFn: () => revokeFn({ data: { partner_id: partner.id } }),
    onSuccess: () => done("Wyłączono dostęp partnera"),
    onError: (e: Error) => toast.error(e.message),
  });
  const preview = useMutation({
    mutationFn: async () => {
      const res = await impersonateFn({ data: { user_id: partner.user_id! } });
      await qc.cancelQueries();
      await switchToImpersonatedSession(res);
    },
    onSuccess: () => {
      qc.clear();
      window.location.href = "/partner";
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const passwordOk = hasAccess ? password.length === 0 || password.length >= 8 : password.length >= 8;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <KeyRound className="h-5 w-5" /> Dostęp do panelu — {partner.full_name}
          </DialogTitle>
          <DialogDescription>
            {hasAccess
              ? "Partner ma dostęp do swojego panelu. Możesz zmienić e-mail lub nadać nowe hasło."
              : "Partner zaloguje się na stronie logowania podanym e-mailem i hasłem, które mu przekażesz. Zobaczy tylko swoje prowizje, dostawy ze swoich ferm, dokumenty i wypłaty."}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="partner-access-email">E-mail do logowania</Label>
            <Input id="partner-access-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="partner-access-password">
              {hasAccess ? "Nowe hasło (zostaw puste, aby nie zmieniać)" : "Hasło (min. 8 znaków)"}
            </Label>
            <Input
              id="partner-access-password"
              type="text"
              autoComplete="off"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
        </div>
        <DialogFooter className="gap-2 sm:justify-between">
          <div className="flex flex-wrap gap-2">
            {hasAccess && (
              <>
                <Button variant="outline" size="sm" disabled={preview.isPending} onClick={() => preview.mutate()}>
                  <Eye className="mr-1 h-4 w-4" /> Podgląd panelu
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="text-destructive"
                  disabled={revoke.isPending}
                  onClick={() => {
                    if (confirm(`Wyłączyć dostęp do panelu dla: ${partner.full_name}? Partner nie będzie mógł się zalogować.`)) revoke.mutate();
                  }}
                >
                  <ShieldOff className="mr-1 h-4 w-4" /> Wyłącz dostęp
                </Button>
              </>
            )}
          </div>
          <Button disabled={save.isPending || !email.includes("@") || !passwordOk} onClick={() => save.mutate()}>
            {hasAccess ? "Zapisz zmiany" : "Utwórz dostęp"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
