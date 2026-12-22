# MySQL 8.4 for Render (private service). The data lives on a persistent disk mounted at
# /var/lib/mysql-disk; a sub-folder is used so the disk's lost+found does not block initialisation.
FROM mysql:8.4
CMD ["mysqld", "--datadir=/var/lib/mysql-disk/data", "--character-set-server=utf8mb4", "--collation-server=utf8mb4_unicode_ci"]
