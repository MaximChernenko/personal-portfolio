// The admin CLI (story 7.1; AD-14, AD-22, Owner Decision 3): run from the
// Owner's machine, never deployed as a service, and the only way to manage
// Owner credentials. `pnpm --filter @portfolio/api admin <command>` after a
// build, with three environment variables set in the shell for this one run
// (README "Admin CLI"):
//
//   ADMIN_DATABASE_URL  postgres URL of portfolio_admin (the auth tables and,
//                       for post-restore, two columns of site_state)
//   BETTER_AUTH_SECRET  the environment's auth secret (held in memory only)
//   AUTH_ORIGIN         the environment's CMS/API origin
//
// Commands:
//   owner create --email <address> [--name <name>]
//   password set
//   totp enrol
//   backup-codes rotate
//   sessions revoke
//   post-restore --deployed-version <N>   after any database restore (AD-21)
//
// Passwords are read without echo, and only from an interactive terminal;
// nothing is read from arguments or files. The otpauth URI and the backup
// codes are printed once, to the terminal. Exit status 0 on success, 1 on any
// failure, with a message naming the failed step and never a value.
import { main } from "./run.js";

process.exitCode = await main(process.argv.slice(2), process.env);
