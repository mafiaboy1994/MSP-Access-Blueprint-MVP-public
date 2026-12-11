import type { ServiceTeam } from "./team-based-profile";

export const exampleTeamBundles: ServiceTeam[] = [
  { name: "Service Desk", bundles: [
    { name: "Reader", tier: "Reader", coverage: "Core", cipp: "Reader", gdap: ["Directory Readers"] },
    { name: "Password Support", tier: "Operator", coverage: "Core", directGdap: "Helpdesk Administrator" },
    { name: "Azure Support Requests", tier: "Operator", coverage: "Core", lighthouse: ["Support Request Contributor"] },
    { name: "User Administration", tier: "Engineer", coverage: "Operations", gdap: ["User Administrator"] },
    { name: "Endpoint Policy", tier: "Engineer", coverage: "Operations", gdap: ["Intune Administrator"] },
    { name: "Exchange Administration", tier: "Admin", gdap: ["Exchange Administrator"] },
    { name: "SharePoint Administration", tier: "Admin", gdap: ["SharePoint Administrator"] }
  ] },
  { name: "Cloud Engineering", bundles: [
    { name: "Reader", tier: "Reader", coverage: "Core", lighthouse: ["Reader"] },
    { name: "Monitoring Changes", tier: "Operator", coverage: "Operations", lighthouse: ["Monitoring Contributor"] },
    { name: "VM Operations", tier: "Engineer", coverage: "Operations", lighthouse: ["Virtual Machine Contributor"] },
    { name: "Backup and Recovery", tier: "Engineer", coverage: "Operations", lighthouse: ["Backup Contributor"] },
    { name: "Network Changes", tier: "Engineer", coverage: "Operations", lighthouse: ["Network Contributor"] },
    { name: "Resource Contributor", tier: "Admin", lighthouse: ["Contributor"],
      description: "Exception for approved Azure resource changes that cannot use a narrower role." },
    { name: "Privileged Authentication", tier: "Admin", gdap: ["Privileged Authentication Administrator"] },
    { name: "Privileged Role Management", tier: "Admin", gdap: ["Privileged Role Administrator"] }
  ] },
  { name: "Security Operations", bundles: [
    { name: "Reader", tier: "Reader", coverage: "Security", gdap: ["Security Reader"], lighthouse: ["Security Reader", "Microsoft Sentinel Reader"] },
    { name: "Operator", tier: "Operator", coverage: "Security", gdap: ["Security Operator"], lighthouse: ["Microsoft Sentinel Responder"] },
    { name: "Run Playbooks", tier: "Engineer", coverage: "Security", lighthouse: ["Microsoft Sentinel Playbook Operator"] },
    { name: "Sentinel Configuration", tier: "Admin", lighthouse: ["Microsoft Sentinel Contributor"] },
    { name: "Microsoft 365 Security Configuration", tier: "Admin", gdap: ["Security Administrator"] }
  ] },
  { name: "FinOps", bundles: [
    { name: "Reader", tier: "Reader", coverage: "Core", lighthouse: ["Cost Management Reader"] },
    { name: "Billing Administration", tier: "Admin", gdap: ["Billing Administrator"] }
  ] },
  { name: "Service Delivery", bundles: [
    { name: "Reader", tier: "Reader", coverage: "Core", gdap: ["Reports Reader"], lighthouse: ["Monitoring Reader"] }
  ] },
  { name: "Account Management", bundles: [
    { name: "Reader", tier: "Reader", coverage: "Core", gdap: ["Reports Reader"] }
  ] },
  { name: "Pre-Sales", bundles: [
    { name: "Reader", tier: "Reader",
      description: "Use approved reports for pre-sales. Add a customer-specific mapping if direct access is agreed." }
  ] },
  { name: "Voice Engineering", bundles: [
    { name: "Reader", tier: "Reader", cipp: "Voice Reader" },
    { name: "Call Quality Support", tier: "Operator", coverage: "Operations", gdap: ["Teams Communications Support Specialist"] },
    { name: "Telephony Changes", tier: "Engineer", gdap: ["Teams Telephony Administrator"] },
    { name: "Teams Devices", tier: "Engineer", gdap: ["Teams Devices Administrator"] },
    { name: "Teams Administration", tier: "Admin", gdap: ["Teams Administrator"] }
  ] }
];
