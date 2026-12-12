#!/usr/bin/env bash
# Usage: ./price.sh <service-code> <usage-type> [database-engine]
# Prints today's on-demand price line from the AWS Price List API.
extra=()
[ -n "$3" ] && extra=(Type=TERM_MATCH,Field=databaseEngine,Value="$3")
aws pricing get-products --region us-east-1 --service-code "$1" \
  --filters Type=TERM_MATCH,Field=usagetype,Value="$2" "${extra[@]}" \
  --query 'PriceList[0]' --output text |
python3 -c "import json,sys
p=json.loads(sys.stdin.read())
for t in p['terms']['OnDemand'].values():
    for d in t['priceDimensions'].values(): print(d['description'].strip())"
