#!/usr/bin/env python3
import re

f = "/home/lotustelecom/mesaos/.env"
t = open(f).read()
t = re.sub(r'MESAOS_ADMIN_EMAIL=.*', r'MESAOS_ADMIN_EMAIL="admin@lotustelecom.com"', t)
t = re.sub(r'MESAOS_ADMIN_PASSWORD=.*', r'MESAOS_ADMIN_PASSWORD="7zWh!p@FvwsjHDkP"', t)
open(f, "w").write(t)
print("OK: admin email and password updated")
print(t)
