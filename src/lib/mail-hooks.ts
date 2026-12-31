import "server-only";

/**
 * Mail hooks. No provider is connected yet.
 * Later: prefer the mail service Simon's boss already uses, otherwise Resend.
 * Do not send mail and do not read a mail API key here.
 */

export type MailHookResult = {
  sent: false;
  reason: "mail_not_connected";
};

async function notConnected(): Promise<MailHookResult> {
  return { sent: false, reason: "mail_not_connected" };
}

export async function notifyDemandeRecue(_input: {
  numero: string;
  email: string;
}): Promise<MailHookResult> {
  return notConnected();
}

export async function notifyDemandeApprouvee(_input: {
  numero: string;
  email: string;
}): Promise<MailHookResult> {
  return notConnected();
}

export async function notifyDemandeRefusee(_input: {
  numero: string;
  email: string;
}): Promise<MailHookResult> {
  return notConnected();
}

export async function notifyDemandeRelance(_input: {
  numero: string;
  email: string;
}): Promise<MailHookResult> {
  return notConnected();
}

export async function sendInvitationEmail(_input: {
  email: string;
  invitationId: string;
}): Promise<MailHookResult> {
  return notConnected();
}