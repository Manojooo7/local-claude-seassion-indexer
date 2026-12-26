"use client";

import { usePreferences } from "@/hooks/settings/use-preferences";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";

/** Hiding secrets and how often to rescan. */
export function PreferencesCard({ redactSecrets, autoScanSeconds }: { redactSecrets: boolean; autoScanSeconds: number }) {
  const { save } = usePreferences();
  return (
    <Card>
      <CardHeader>
        <CardTitle>Preferences</CardTitle>
      </CardHeader>
      {/* React resets a form after its action runs, back to the defaults it was first rendered
          with. Keying on the saved values remounts it with the new ones instead. */}
      <form action={save} key={`${redactSecrets}:${autoScanSeconds}`}>
        <CardContent className="space-y-5">
          <div className="flex items-start justify-between gap-6">
            <div className="space-y-1">
              <Label htmlFor="redactSecrets">Hide secrets</Label>
              <p className="text-sm text-muted-foreground">Mask values that look like API keys, tokens and passwords when showing sessions.</p>
            </div>
            <Switch id="redactSecrets" name="redactSecrets" defaultChecked={redactSecrets} />
          </div>
          <Separator />
          <div className="flex items-start justify-between gap-6">
            <div className="space-y-1">
              <Label htmlFor="autoScanSeconds">Rescan every</Label>
              <p className="text-sm text-muted-foreground">Seconds between automatic scans. 0 scans only when you ask.</p>
            </div>
            <div className="flex items-center gap-2">
              <Input
                id="autoScanSeconds"
                type="number"
                name="autoScanSeconds"
                min={0}
                defaultValue={autoScanSeconds}
                className="w-24 text-right tabular-nums"
              />
              <span className="text-sm text-muted-foreground">s</span>
            </div>
          </div>
        </CardContent>
        <CardFooter className="mt-6 justify-end">
          <Button type="submit" size="sm">
            Save preferences
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}
