# Hosting the dashboard on the OptiPlex

The dashboard is plain files, so the OptiPlex only needs a small web server and a Cloudflare tunnel.
Nothing is opened on your router, and nginx only listens on the OptiPlex itself.

## Steps (on the OptiPlex, Debian or Ubuntu)

1. Get the project onto it, for example `git clone <your repo>` or copy the folder with `scp -r`.
2. From the project folder run:

   ```bash
   sudo bash deploy/setup-optiplex.sh
   ```

   It asks you to choose a username and password for the dashboard, then prints the public address.
3. Open the address ending in `/dashboard.html` on your phone, sign in, and use your browser's
   Install option.

Run the same command again whenever you change the project, to publish the new files.

## Good to know

- **The address changes.** A free quick tunnel (no domain) gets a new `*.trycloudflare.com`
  address each time it restarts, such as after a reboot, and Cloudflare offers no uptime promise for
  it. Find the current one with `journalctl -u jdsd-tunnel | grep trycloudflare | tail -n 1`.
  A fixed address needs a domain on Cloudflare (about US$10 a year) and a named tunnel.
- **Password.** Only `dashboard.html` is password-protected. The quiz, invoice and terms pages stay open.
  Always use the dashboard over the `https://` link, since the password is sent with the request.
- **Data stays in each browser.** The server holds no data, so your phone and your PC will show
  different clients and invoices until a real backend exists. Use Devices > Back up data and
  Restore backup to move data between them.
- **Manage it.**
  `sudo systemctl status nginx jdsd-tunnel`, `sudo systemctl restart jdsd-tunnel`.
  To change the password: `sudo htpasswd /etc/nginx/jdsd.htpasswd jd`.
