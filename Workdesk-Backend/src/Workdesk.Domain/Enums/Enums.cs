namespace Workdesk.Domain.Enums;

// Access roles, mirrored 1:1 from the role MyHE hands over in the SSO assertion.
//   Admin    = full access to the desk and its data.
//   Uploader = record and edit payments, receipts, schedule entries and settings.
//   Approver = read-only here (review), kept so the MyHE role maps cleanly.
//   Viewer   = read-only.
// Writes require Admin or Uploader (see WorkdeskAccess); everyone else is view-only.
public enum UserRole { Approver = 0, Uploader = 1, Viewer = 2, Admin = 3 }

public enum AuditAction { Create = 0, Update = 1, Delete = 2, Download = 3, Login = 4, Upload = 5, Assign = 6, Export = 7 }
